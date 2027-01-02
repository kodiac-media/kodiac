import { RequiredPermission } from "@dextinity/cms-api";
import { Args, ArgsType, Field, ID, Int, Mutation, Query, Resolver } from "@nestjs/graphql";
import { Title } from "@src/library/entities/title.entity";
import { ViewerId } from "@src/playback/viewer-id.decorator";
import { IsBoolean, IsInt, IsUUID, Max, Min } from "class-validator";

import { WatchlistService } from "./watchlist.service";

@ArgsType()
class WatchlistArgs {
    @Field(() => Int, { defaultValue: 20 })
    @IsInt()
    @Min(1)
    @Max(100)
    limit: number;
}

@ArgsType()
class UpdateWatchlistArgs {
    @Field(() => ID)
    @IsUUID()
    titleId: string;

    @Field()
    @IsBoolean()
    isSaved: boolean;
}

@Resolver()
@RequiredPermission(["library"], { skipScopeCheck: true })
export class WatchlistResolver {
    constructor(private readonly watchlistService: WatchlistService) {}

    @Query(() => [Title], { description: "Titles that the current user has saved, the last one first. Leaves out titles that cannot be played." })
    async watchlist(@Args() { limit }: WatchlistArgs, @ViewerId() viewerId: string): Promise<Title[]> {
        return this.watchlistService.findTitles(viewerId, limit);
    }

    @Query(() => [ID], { description: "IDs of all titles that the current user has saved" })
    async watchlistTitleIds(@ViewerId() viewerId: string): Promise<string[]> {
        return this.watchlistService.findTitleIds(viewerId);
    }

    @Mutation(() => Boolean, { description: "Returns false if the title does not exist anymore" })
    async updateWatchlist(@Args() { titleId, isSaved }: UpdateWatchlistArgs, @ViewerId() viewerId: string): Promise<boolean> {
        return this.watchlistService.update(viewerId, titleId, isSaved);
    }
}
