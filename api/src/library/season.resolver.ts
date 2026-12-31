import { RequiredPermission } from "@dextinity/cms-api";
import { Args, Parent, ResolveField, Resolver } from "@nestjs/graphql";

import { Episode } from "./entities/episode.entity";
import { Language } from "./entities/library.enums";
import { MediaFile } from "./entities/media-file.entity";
import { Season } from "./entities/season.entity";

@Resolver(() => Season)
@RequiredPermission(["library"], { skipScopeCheck: true })
export class SeasonResolver {
    @ResolveField(() => [Episode])
    async episodes(@Parent() season: Season): Promise<Episode[]> {
        return season.episodes.loadItems();
    }
}

@Resolver(() => Episode)
@RequiredPermission(["library"], { skipScopeCheck: true })
export class EpisodeResolver {
    @ResolveField(() => String, { nullable: true, description: "Falls back to English" })
    async name(
        @Parent() episode: Episode,
        @Args("language", { type: () => Language, defaultValue: Language.en }) language: Language,
    ): Promise<string | null> {
        const translations = await episode.translations.loadItems();
        const getName = (wanted: Language) => translations.find((translation) => translation.language === wanted)?.name;
        return getName(language) || getName(Language.en) || null;
    }

    @ResolveField(() => Season)
    async season(@Parent() episode: Episode): Promise<Season> {
        return episode.season.loadOrFail();
    }

    @ResolveField(() => [MediaFile])
    async files(@Parent() episode: Episode): Promise<MediaFile[]> {
        return episode.files.loadItems();
    }
}
