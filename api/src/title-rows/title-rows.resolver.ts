import { RequiredPermission } from "@dextinity/cms-api";
import { Args, ArgsType, Field, Int, Query, Resolver } from "@nestjs/graphql";
import { ViewerId } from "@src/playback/viewer-id.decorator";
import { IsInt, Max, Min } from "class-validator";

import { Recommendation } from "./dto/recommendation.object";
import { UpcomingEpisode } from "./dto/upcoming-episode.object";
import { TitleRowsService } from "./title-rows.service";

@ArgsType()
class TitleRowArgs {
    @Field(() => Int, { defaultValue: 20 })
    @IsInt()
    @Min(1)
    @Max(50)
    limit: number;
}

@Resolver()
@RequiredPermission(["library"], { skipScopeCheck: true })
export class TitleRowsResolver {
    constructor(private readonly titleRowsService: TitleRowsService) {}

    @Query(() => Recommendation, { nullable: true, description: "Null if the current user has not finished anything yet" })
    async recommendation(@Args() { limit }: TitleRowArgs, @ViewerId() viewerId: string): Promise<Recommendation | null> {
        return this.titleRowsService.findRecommendation(viewerId, limit);
    }

    @Query(() => [UpcomingEpisode], { description: "The next episode of each series that airs today or later" })
    async upcomingEpisodes(@Args() { limit }: TitleRowArgs): Promise<UpcomingEpisode[]> {
        return this.titleRowsService.findUpcomingEpisodes(limit);
    }
}
