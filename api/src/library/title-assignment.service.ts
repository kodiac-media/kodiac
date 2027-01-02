import { EntityManager, ref } from "@mikro-orm/postgresql";
import { BadRequestException, Injectable } from "@nestjs/common";

import type { EntryAssignmentInput } from "./dto/entry-assignment.input";
import type { EntryEpisode, EntryEpisodes } from "./dto/entry-episodes.object";
import { Episode } from "./entities/episode.entity";
import { Library } from "./entities/library.entity";
import { Language, LibraryScanStatus, MatchSource, TitleType } from "./entities/library.enums";
import type { MediaFile } from "./entities/media-file.entity";
import { Title } from "./entities/title.entity";
import { MediaFileAssignmentService } from "./media-file-assignment.service";
import { MetadataProvider } from "./metadata/metadata-provider";
import { getDetectedKey } from "./metadata/pick-best-match";
import { TitleMetadataService } from "./metadata/title-metadata.service";
import { LibraryScanService } from "./scan/library-scan.service";
import { type NamedEpisode, suggestEpisode } from "./suggest-episode";

/** Changes what a title is, if it was not recognized or is something else. */
@Injectable()
export class TitleAssignmentService {
    constructor(
        private readonly entityManager: EntityManager,
        private readonly libraryScanService: LibraryScanService,
        private readonly mediaFileAssignmentService: MediaFileAssignmentService,
        private readonly metadataProvider: MetadataProvider,
        private readonly titleMetadataService: TitleMetadataService,
    ) {}

    /** Returns the episodes of a series from the metadata source, with the seasons of the title if it is already in the library. */
    async getEntryEpisodes(title: Title, metadataId: string, language: Language): Promise<EntryEpisodes> {
        const [file] = await title.files.loadItems();
        const existing = await this.findTitle(this.entityManager, title.library.id, TitleType.series, metadataId);
        const episodes = existing ? await this.getStoredEpisodes(existing) : await this.loadEpisodes(metadataId);
        const suggested = file && suggestEpisode(file.path, episodes);
        const toResult = ({ season, number, translations }: TranslatedEpisode): EntryEpisode => ({
            season,
            number,
            name: translations[language] ?? translations.en ?? null,
        });
        return { episodes: episodes.map(toResult), suggestion: suggested ? toResult(suggested) : null };
    }

    /** Moves the only file of the title to another movie or series, which is added if the library does not contain it. Returns its ID. */
    async assignToEntry(titleId: string, { type, metadataId, season, episodes }: EntryAssignmentInput): Promise<string> {
        const em = this.entityManager.fork();
        const title = await em.findOneOrFail(Title, titleId, { populate: ["files"] });
        const file = getOnlyFile(title);
        if ((type === TitleType.series) !== (season != null && episodes.length > 0)) {
            throw new BadRequestException("Series need a season and an episode, movies must not have them");
        }

        const existing = await this.findTitle(em, title.library.id, type, metadataId);
        const target = existing ?? (await this.createTitle(em, title.library.id, type, metadataId));
        await this.mediaFileAssignmentService.assign(file.id, { titleId: target.id, season, episodes });
        if (!existing) {
            await this.titleMetadataService.refresh(target.id, { loadMetadata: true });
        }
        return target.id;
    }

    /** Starts a scan, because only the media service can read the name and the ID from the path. Throws during a scan, which would miss the change. */
    async reset(titleId: string): Promise<void> {
        const em = this.entityManager.fork();
        const title = await em.findOneOrFail(Title, titleId, { populate: ["library", "files"] });
        const library = title.library.$;
        if (library.scanStatus === LibraryScanStatus.running) {
            throw new BadRequestException("The library is being scanned");
        }

        await this.titleMetadataService.removeMatch(titleId);
        const [file, ...otherFiles] = title.files;
        // `assignToEntry` also assigns the file, which would keep it in this title. Several files were assigned one by one.
        if (file?.isAssignedManually && otherFiles.length === 0) {
            file.isAssignedManually = false;
            // The scan handles the file as changed
            file.modifiedAtMs = 0;
            await em.flush();
        }
        // The scan reads all paths again
        await em.nativeUpdate(Library, { id: library.id }, { scannedType: null });
        await this.libraryScanService.start(library);
    }

    private findTitle(em: EntityManager, library: string, type: TitleType, metadataId: string): Promise<Title | null> {
        return em.findOne(Title, { library, type, metadataId }, { orderBy: { createdAt: "asc", id: "asc" } });
    }

    private async createTitle(em: EntityManager, library: string, type: TitleType, metadataId: string): Promise<Title> {
        const metadata = await (type === TitleType.movie ? this.metadataProvider.getMovie(metadataId) : this.metadataProvider.getSeries(metadataId));
        if (!metadata) {
            throw new BadRequestException("The metadata source does not have this entry");
        }
        const detectedName = metadata.translations.en.name ?? metadata.originalName;
        const detectedYear = metadata.year;
        // So that scans add other files with this name, unless another title already has it
        const key = getDetectedKey({ title: detectedName, year: detectedYear });
        const isUsed = (await em.count(Title, { library, type, detectedKey: key })) > 0;
        const title = em.create(Title, {
            library: ref(Library, library),
            type,
            detectedName,
            detectedYear,
            detectedKey: isUsed ? `${key}|tmdb-${metadataId}` : key,
            year: detectedYear,
            metadataId,
            matchSource: MatchSource.manual,
        });
        await em.flush();
        return title;
    }

    private async getStoredEpisodes(title: Title): Promise<TranslatedEpisode[]> {
        const episodes = await this.entityManager.find(
            Episode,
            { season: { title }, isInMetadataSource: true },
            { populate: ["season", "translations"], orderBy: { season: { number: "asc" }, number: "asc" } },
        );
        return episodes.map(({ season, number, translations }) =>
            toTranslatedEpisode(
                season.$.number,
                number,
                Object.fromEntries(translations.getItems().map(({ language, name }) => [language, name ?? null])),
            ),
        );
    }

    private async loadEpisodes(metadataId: string): Promise<TranslatedEpisode[]> {
        const series = await this.metadataProvider.getSeries(metadataId);
        const numbers = (series?.seasonEpisodeCounts ?? []).map(({ season }) => season).sort((a, b) => a - b);
        const seasons = await Promise.all(
            numbers.map(async (number) => ({ number, season: await this.metadataProvider.getSeason(metadataId, number) })),
        );
        return seasons.flatMap(({ number: seasonNumber, season }) =>
            (season?.episodes ?? []).map(({ number, translations }) =>
                toTranslatedEpisode(seasonNumber, number, { de: translations.de.name, en: translations.en.name }),
            ),
        );
    }
}

interface TranslatedEpisode extends NamedEpisode {
    translations: Partial<Record<Language, string | null>>;
}

function toTranslatedEpisode(season: number, number: number, translations: TranslatedEpisode["translations"]): TranslatedEpisode {
    return { season, number, translations, names: Object.values(translations).filter((name) => name !== null) };
}

/** The episode of each file would have to be chosen, which is possible with the files themselves. */
function getOnlyFile({ files }: Title): MediaFile {
    if (files.length !== 1) {
        throw new BadRequestException("Only a title with a single file can become another type");
    }
    return files[0];
}
