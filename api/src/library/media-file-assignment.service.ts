import { EntityManager, ref } from "@mikro-orm/postgresql";
import { BadRequestException, Injectable } from "@nestjs/common";

import type { MediaFileAssignmentInput } from "./dto/media-file-assignment.input";
import type { MediaFileAssignment } from "./dto/media-file-assignment.object";
import { Episode } from "./entities/episode.entity";
import { Library } from "./entities/library.entity";
import { MediaFileProblem, TitleType } from "./entities/library.enums";
import { MediaFile } from "./entities/media-file.entity";
import { Title } from "./entities/title.entity";
import { TitleMetadataService } from "./metadata/title-metadata.service";
import { LibraryScanService, removeOldEpisodes } from "./scan/library-scan.service";
import { suggestEpisode, suggestSeason } from "./suggest-episode";

@Injectable()
export class MediaFileAssignmentService {
    constructor(
        private readonly entityManager: EntityManager,
        private readonly libraryScanService: LibraryScanService,
        private readonly titleMetadataService: TitleMetadataService,
    ) {}

    async assign(fileId: string, { titleId, season, episodes }: MediaFileAssignmentInput): Promise<void> {
        const em = this.entityManager.fork();
        const file = await em.findOneOrFail(MediaFile, fileId, { populate: ["episodes"] });
        const title = await em.findOneOrFail(Title, { id: titleId, library: file.library });
        const isSeries = title.type === TitleType.series;
        const hasSeason = season !== null && season !== undefined;
        if (isSeries !== hasSeason || isSeries !== episodes.length > 0) {
            throw new BadRequestException("Series need a season and an episode, movies must not have them");
        }

        const previousTitleId = file.title?.id;
        em.assign(file, {
            title: ref(title),
            detectedSeason: season ?? null,
            detectedEpisodes: episodes.toSorted((a, b) => a - b),
            isAssignedManually: true,
            problem: file.problem === MediaFileProblem.notRecognized ? null : file.problem,
            ignoredFileProblem: null,
        });
        removeOldEpisodes(file, title);
        await em.flush();

        await this.titleMetadataService.refresh(titleId, { loadMetadata: false });
        if (previousTitleId && previousTitleId !== titleId) {
            const deletedTitles = await em.nativeDelete(Title, { id: previousTitleId, files: { $none: {} } });
            if (deletedTitles === 0) {
                await this.titleMetadataService.refresh(previousTitleId, { loadMetadata: false });
            }
        }
    }

    /** Starts a scan, because only the media service can read the title and the episodes from the path. */
    async reset(fileId: string): Promise<void> {
        const em = this.entityManager.fork();
        const file = await em.findOneOrFail(MediaFile, fileId);
        file.isAssignedManually = false;
        // The scan handles the file as changed
        file.modifiedAtMs = 0;
        await em.flush();
        await this.libraryScanService.start(await em.findOneOrFail(Library, file.library.id));
    }

    /** Returns the current assignment. For a file without a title, it suggests the title of the files next to it. */
    async getAssignment(file: MediaFile): Promise<MediaFileAssignment | null> {
        const title = await file.title?.load();
        if (title) {
            const episodes = await file.episodes.loadItems();
            const season = await episodes[0]?.season.loadOrFail();
            return { title, season: season?.number ?? null, episodes: episodes.map(({ number }) => number).toSorted((a, b) => a - b) };
        }

        const suggestedTitle = await this.findTitleOfNeighbor(file);
        if (!suggestedTitle) {
            return null;
        }
        if (suggestedTitle.type === TitleType.movie) {
            return { title: suggestedTitle, season: null, episodes: [] };
        }
        const episodes = await this.entityManager.find(Episode, { season: { title: suggestedTitle } }, { populate: ["season", "translations"] });
        const episode = suggestEpisode(
            file.path,
            episodes.map(({ season, number, translations }) => ({
                season: season.$.number,
                number,
                names: translations.getItems().flatMap(({ name }) => name ?? []),
            })),
        );
        return episode
            ? { title: suggestedTitle, season: episode.season, episodes: [episode.number] }
            : { title: suggestedTitle, season: suggestSeason(file.path), episodes: [] };
    }

    private async findTitleOfNeighbor({ library, path }: MediaFile): Promise<Title | null> {
        const { folders } = await library.loadOrFail();
        for (let end = path.lastIndexOf("/"); end > 0; end = path.lastIndexOf("/", end - 1)) {
            const folder = path.slice(0, end);
            // The folders of the library contain all titles
            if (folders.some((libraryFolder) => libraryFolder === folder || libraryFolder.startsWith(`${folder}/`))) {
                return null;
            }
            const neighbor = await this.entityManager.findOne(
                MediaFile,
                { library, title: { $ne: null }, path: { $like: `${folder.replace(/[\\%_]/g, "\\$&")}/%` } },
                { populate: ["title"], orderBy: { path: "asc" } },
            );
            if (neighbor?.title) {
                return neighbor.title.$;
            }
        }
        return null;
    }
}
