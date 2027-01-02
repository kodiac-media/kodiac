import { describe, expect, it, vi } from "vitest";

import type { AnimeListService } from "../anime/anime-list.service";
import { Language, LibraryType, MatchSource, TitleType } from "../entities/library.enums";
import type { Title } from "../entities/title.entity";
import type { MetadataCandidate, MetadataProvider } from "./metadata-provider";
import { TitleCandidatesService } from "./title-candidates.service";

const createCandidate = (id: string, name = `Entry ${id}`): MetadataCandidate => ({
    id,
    name,
    originalName: name,
    year: 2000,
    overview: null,
    posterPath: null,
});

function createService({ found = {}, animeIds = [] }: { found?: Partial<Record<Language, MetadataCandidate[]>>; animeIds?: string[] }) {
    const search = vi.fn(async ({ language }: { language: Language }) => found[language] ?? []);
    const load = vi.fn(async (id: string) =>
        id === "404"
            ? null
            : {
                  originalName: `Original ${id}`,
                  year: 2000,
                  posterPath: null,
                  translations: { de: { name: null, overview: null }, en: { name: `Loaded ${id}`, overview: null } },
              },
    );
    const provider = { searchMovies: search, searchSeries: search, getMovie: load, getSeries: load } as unknown as MetadataProvider;
    const animeList = { searchIds: async () => animeIds } as unknown as AnimeListService;
    return { service: new TitleCandidatesService(provider, animeList), search, load };
}

const createTitle = (type = LibraryType.anime) => ({ library: { loadOrFail: async () => ({ type }) } }) as unknown as Title;
const options = { search: "Name", type: TitleType.series, language: Language.de };

describe("TitleCandidatesService", () => {
    it("names the sources and shows entries of AniDB first", async () => {
        const { service } = createService({ found: { de: [createCandidate("1"), createCandidate("2")] }, animeIds: ["2", "3"] });
        const candidates = await service.find(createTitle(), options);
        expect(candidates.map(({ id, sources }) => [id, sources])).toEqual([
            ["2", [MatchSource.anidb, MatchSource.search]],
            ["3", [MatchSource.anidb]],
            ["1", [MatchSource.search]],
        ]);
        expect(candidates[1].name).toBe("Loaded 3");
    });

    it("uses AniDB only for anime libraries", async () => {
        const { service } = createService({ found: { de: [createCandidate("1")] }, animeIds: ["2"] });
        expect((await service.find(createTitle(LibraryType.series), options)).map(({ id }) => id)).toEqual(["1"]);
    });

    it("leaves out entries of AniDB that do not exist anymore", async () => {
        const { service } = createService({ animeIds: ["404"] });
        expect(await service.find(createTitle(), options)).toEqual([]);
    });

    it("finds an ID and names that are a number", async () => {
        const { service } = createService({ found: { de: [createCandidate("7", "1917")] } });
        expect((await service.find(createTitle(), { ...options, search: "1917" })).map(({ id }) => id)).toEqual(["1917", "7"]);
    });

    it("only loads the entry of a link with the same type", async () => {
        const { service, search } = createService({ found: { de: [createCandidate("7")] } });
        const link = "https://www.themoviedb.org/tv/5";
        expect((await service.find(createTitle(), { ...options, search: link })).map(({ id }) => id)).toEqual(["5"]);
        expect(await service.find(createTitle(), { ...options, type: TitleType.movie, search: link })).toEqual([]);
        expect(search).not.toHaveBeenCalled();
    });

    it("searches in the other language if nothing is found", async () => {
        const { service } = createService({ found: { en: [createCandidate("1")] } });
        expect((await service.find(createTitle(), options)).map(({ id }) => id)).toEqual(["1"]);
    });
});
