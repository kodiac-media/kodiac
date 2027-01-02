import { Injectable } from "@nestjs/common";

import { AnimeListService } from "../anime/anime-list.service";
import { Language, languages, LibraryType, MatchSource, TitleType } from "../entities/library.enums";
import type { Title } from "../entities/title.entity";
import { type MetadataCandidate, MetadataProvider, type TitleMetadata } from "./metadata-provider";
import { readMetadataId } from "./read-metadata-id";

export type TitleCandidate = MetadataCandidate & { sources: MatchSource[] };

interface CandidateSearch {
    search: string;
    type: TitleType;
    language: Language;
}

/** Entries of the metadata source that an admin can choose for a title. */
@Injectable()
export class TitleCandidatesService {
    constructor(
        private readonly metadataProvider: MetadataProvider,
        private readonly animeListService: AnimeListService,
    ) {}

    /** An ID comes first, then the entries that AniDB knows with this name, then the other ones. */
    async find(title: Title, { search, type, language }: CandidateSearch): Promise<TitleCandidate[]> {
        const reference = readMetadataId(search);
        const byId = reference && (reference.type ?? type) === type ? await this.load(type, reference.id, language) : null;
        // Names can also be a number, such as `1917`, but not a link
        const found = reference?.type ? [] : await this.searchByName({ search, type, language });
        const isAnime = (await title.library.loadOrFail()).type === LibraryType.anime;
        const animeIds = isAnime && !reference?.type ? await this.animeListService.searchIds(search, type) : [];

        const anime = await Promise.all(animeIds.map((id) => found.find((candidate) => candidate.id === id) ?? this.load(type, id, language)));
        const candidates = new Map<string, TitleCandidate>();
        for (const candidate of [byId, ...anime, ...found]) {
            if (candidate && !candidates.has(candidate.id)) {
                const isInSearch = candidate === byId || found.some(({ id }) => id === candidate.id);
                candidates.set(candidate.id, {
                    ...candidate,
                    sources: [...(animeIds.includes(candidate.id) ? [MatchSource.anidb] : []), ...(isInSearch ? [MatchSource.search] : [])],
                });
            }
        }
        return [...candidates.values()];
    }

    private async searchByName({ search, type, language }: CandidateSearch): Promise<MetadataCandidate[]> {
        for (const searchLanguage of [language, ...languages.filter((other) => other !== language)]) {
            const options = { name: search, language: searchLanguage };
            const found = await (type === TitleType.movie
                ? this.metadataProvider.searchMovies(options)
                : this.metadataProvider.searchSeries(options));
            if (found.length > 0) {
                return found;
            }
        }
        return [];
    }

    private async load(type: TitleType, id: string, language: Language): Promise<MetadataCandidate | null> {
        const metadata = await (type === TitleType.movie ? this.metadataProvider.getMovie(id) : this.metadataProvider.getSeries(id));
        return metadata && toCandidate(id, metadata, language);
    }
}

function toCandidate(id: string, { translations, originalName, year, posterPath }: TitleMetadata, language: Language): MetadataCandidate {
    const { en, [language]: translation } = translations;
    return {
        id,
        name: translation.name ?? en.name ?? originalName,
        originalName,
        year,
        overview: translation.overview ?? en.overview,
        posterPath,
    };
}
