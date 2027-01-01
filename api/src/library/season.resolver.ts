import { RequiredPermission } from "@dextinity/cms-api";
import { Parent, ResolveField, Resolver } from "@nestjs/graphql";

import { Episode } from "./entities/episode.entity";
import { Season } from "./entities/season.entity";
import { Title } from "./entities/title.entity";

@Resolver(() => Season)
@RequiredPermission(["library"], { skipScopeCheck: true })
export class SeasonResolver {
    @ResolveField(() => Title)
    async title(@Parent() season: Season): Promise<Title> {
        return season.title.loadOrFail();
    }

    @ResolveField(() => [Episode])
    async episodes(@Parent() season: Season): Promise<Episode[]> {
        return season.episodes.loadItems();
    }
}
