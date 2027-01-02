import type { EntityManager } from "@mikro-orm/postgresql";
import { describe, expect, it, vi } from "vitest";

import type { AnimeListService } from "../anime/anime-list.service";
import { Language, TitleType } from "../entities/library.enums";
import type { MediaFile } from "../entities/media-file.entity";
import type { EpisodeOrder, Title } from "../entities/title.entity";
import type { MetadataProvider } from "./metadata-provider";
import { TitleMetadataService } from "./title-metadata.service";

const createCollection = <Item>(items: Item[]) => Object.assign(items, { getItems: () => items });
const numbers = [1, 2, 3, 4];
const noTranslation = { name: null, overview: null };

function createSeries(episodeOrder: EpisodeOrder | null) {
    const files = numbers.map((number) => ({
        path: `Series E0${number}.mkv`,
        durationMs: 24 * 60_000,
        isAssignedManually: false,
        episodes: createCollection([]),
    }));
    const episodes = [1, 2].map((number) => ({
        number,
        isInMetadataSource: true,
        translations: createCollection([Language.de, Language.en].map((language) => ({ language, ...noTranslation, lockedFields: [] }))),
    }));
    const title = {
        type: TitleType.series,
        metadataId: "1",
        seasonEpisodeCounts: [{ season: 1, episodes: 2 }],
        episodeOrder,
        seasons: createCollection([{ number: 1, episodes: createCollection(episodes) }]),
        files: createCollection(files),
    };
    const fileNumbers = new Map(files.map((file, index) => [file as unknown as MediaFile, { season: 1, episodes: [numbers[index]] }]));
    return { title: title as unknown as Title, fileNumbers };
}

describe("TitleMetadataService", () => {
    it("keeps the previous order of the episodes if the orders cannot be loaded", async () => {
        const provider = {
            getSeason: async () => ({
                posterPath: null,
                episodes: [1, 2].map((number) => ({
                    number,
                    airDate: null,
                    runtimeMinutes: 24,
                    stillPath: null,
                    translations: { de: noTranslation, en: noTranslation },
                })),
            }),
            getEpisodeOrders: vi.fn().mockRejectedValue(new Error("TMDB responded with 500")),
        };
        const em = { assign: Object.assign } as unknown as EntityManager;
        const service = new TitleMetadataService(em, provider as unknown as MetadataProvider, {} as AnimeListService);
        const previousOrder: EpisodeOrder = {
            name: "International",
            isContinuous: true,
            seasons: [{ number: 1, episodes: numbers.map((number) => ({ season: number > 2 ? 0 : 1, episode: number > 2 ? number - 2 : number })) }],
        };

        const { title, fileNumbers } = createSeries(previousOrder);
        await expect(service["loadSeasons"](em, title, fileNumbers)).rejects.toThrow("TMDB responded with 500");
        expect(provider.getEpisodeOrders).toHaveBeenCalledOnce();
        expect(title.episodeOrder).toEqual(previousOrder);
    });
});
