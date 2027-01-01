import { RequiredPermission } from "@dextinity/cms-api";
import { Args, Mutation, Query, Resolver } from "@nestjs/graphql";
import { SettingsService } from "@src/settings/settings.service";

import { AnimeSettingsInput } from "../dto/anime-settings.input";
import { AnimeSettings } from "../dto/anime-settings.object";
import { AnimeListService } from "./anime-list.service";

@Resolver(() => AnimeSettings)
@RequiredPermission(["settings"], { skipScopeCheck: true })
export class AnimeSettingsResolver {
    constructor(
        private readonly animeListService: AnimeListService,
        private readonly settingsService: SettingsService,
    ) {}

    @Query(() => AnimeSettings)
    async animeSettings(): Promise<AnimeSettings> {
        const { isAnimeListUsed, animeListLoadedAt } = await this.settingsService.get();
        return {
            isAnimeListUsed,
            animeListLoadedAt,
            animeNameCount: await this.animeListService.countNames(),
            nextAnimeListUpdateAt: await this.animeListService.getNextUpdateAt(),
        };
    }

    @Mutation(() => AnimeSettings, { description: "The next scan recognizes all anime again that are not assigned yet" })
    async updateAnimeSettings(@Args("input", { type: () => AnimeSettingsInput }) input: AnimeSettingsInput): Promise<AnimeSettings> {
        await this.settingsService.update({ isAnimeListUsed: input.isAnimeListUsed });
        return this.animeSettings();
    }
}
