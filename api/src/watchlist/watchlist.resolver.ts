import { RequiredPermission } from "@dextinity/cms-api";
import { Args, ArgsType, Field, ID, Int, Mutation, Query, Resolver } from "@nestjs/graphql";
import { Title } from "@src/library/entities/title.entity";
import { ViewerId } from "@src/playback/viewer-id.decorator";
import { IsBoolean, IsInt, IsOptional, IsUUID, Min } from "class-validator";

import { WatchlistService } from "./watchlist.service";

@ArgsType()
class WatchlistArgs {
    @Field(() => Int, { nullable: true, description: "All titles if it is not set" })
    @IsOptional()
    @IsInt()
    @Min(1)
    limit?: number;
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

    @Query(() => [Title], {
        description:
            "Titles that the current user has saved, the last one first. Leaves out titles that cannot be played, and contains a title of several libraries only once.",
    })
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
