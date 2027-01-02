import { RequiredPermission } from "@dextinity/cms-api";
import { Args, ArgsType, Field, ID, Int, Mutation, Query, Resolver } from "@nestjs/graphql";
import { Episode } from "@src/library/entities/episode.entity";
import { ArrayMaxSize, IsInt, IsUUID, Max, Min } from "class-validator";

import { PlaybackProgressInput, RenewPlaybackInput, StartPlaybackInput } from "./dto/playback.input";
import { ItemToWatch, PlayableItem, Playback } from "./dto/playback.object";
import { PlaybackState } from "./entities/playback-state.entity";
import { PlaybackService } from "./playback.service";
import { PlaybackStateService } from "./playback-state.service";
import { ViewerId } from "./viewer-id.decorator";

const MAX_ITEMS = 2000;

@ArgsType()
class PlaybackStatesArgs {
    @Field(() => [ID], { description: "IDs of movies and episodes" })
    @IsUUID(undefined, { each: true })
    @ArrayMaxSize(MAX_ITEMS)
    itemIds: string[];
}

@ArgsType()
class ItemsToWatchArgs {
    @Field(() => [ID])
    @IsUUID(undefined, { each: true })
    @ArrayMaxSize(50)
    titleIds: string[];
}

@ArgsType()
class StartedItemsArgs {
    @Field(() => Int, { defaultValue: 20 })
    @IsInt()
    @Min(1)
    @Max(50)
    limit: number;
}

@ArgsType()
class ResetPlaybackProgressArgs {
    @Field(() => ID)
    @IsUUID()
    titleId: string;
}

@Resolver()
@RequiredPermission(["library"], { skipScopeCheck: true })
export class PlaybackResolver {
    constructor(
        private readonly playbackService: PlaybackService,
        private readonly playbackStateService: PlaybackStateService,
    ) {}

    @Query(() => PlayableItem, { nullable: true, description: "Movie or episode with this ID" })
    async playableItem(@Args("id", { type: () => ID }) id: string): Promise<PlayableItem | null> {
        return this.playbackService.findItem(id);
    }

    @Query(() => [PlaybackState], {
        description: "Contains only items that the current user has started. For a movie, it is the last watched edition.",
    })
    async playbackStates(@Args() { itemIds }: PlaybackStatesArgs, @ViewerId() viewerId: string): Promise<PlaybackState[]> {
        return this.playbackStateService.find(viewerId, itemIds);
    }

    @Query(() => [PlaybackState], { description: "Progress in each edition of a movie that the current user has started" })
    async editionPlaybackStates(@Args("titleId", { type: () => ID }) titleId: string, @ViewerId() viewerId: string): Promise<PlaybackState[]> {
        return this.playbackStateService.findOfEditions(viewerId, titleId);
    }

    @Query(() => Episode, { nullable: true, description: "Episode with which the current user continues the series" })
    async episodeToWatch(@Args("titleId", { type: () => ID }) titleId: string, @ViewerId() viewerId: string): Promise<Episode | null> {
        return this.playbackStateService.findEpisodeToWatch(viewerId, titleId);
    }

    @Query(() => [ItemToWatch], {
        description: "What the current user watches next in each of the titles. Leaves out titles without a file that can be played.",
    })
    async itemsToWatch(@Args() { titleIds }: ItemsToWatchArgs, @ViewerId() viewerId: string): Promise<ItemToWatch[]> {
        return this.playbackStateService.findItemsToWatch(viewerId, titleIds);
    }

    @Query(() => [ItemToWatch], {
        description: "Movies and series that the current user has started without finishing them, the last watched one first",
    })
    async startedItems(@Args() { limit }: StartedItemsArgs, @ViewerId() viewerId: string): Promise<ItemToWatch[]> {
        return this.playbackStateService.findStartedItems(viewerId, limit);
    }

    @Mutation(() => Playback, { description: "Decides how the device plays the movie or episode" })
    async startPlayback(
        @Args("input", { type: () => StartPlaybackInput }) input: StartPlaybackInput,
        @ViewerId() viewerId: string,
    ): Promise<Playback> {
        return this.playbackService.start({ ...input, viewerId });
    }

    @Mutation(() => String, {
        nullable: true,
        description: "Returns the address to which the client sends a POST request. Its current URL then stays valid. Null if it has to start again.",
    })
    async renewPlayback(
        @Args("input", { type: () => RenewPlaybackInput }) { token }: RenewPlaybackInput,
        @ViewerId() viewerId: string,
    ): Promise<string | null> {
        return this.playbackService.renew(token, viewerId);
    }

    @Mutation(() => PlaybackState, { nullable: true, description: "Null if the movie or episode does not exist anymore" })
    async reportPlaybackProgress(
        @Args("input", { type: () => PlaybackProgressInput }) input: PlaybackProgressInput,
        @ViewerId() viewerId: string,
    ): Promise<PlaybackState | null> {
        return this.playbackStateService.report(viewerId, input);
    }

    @Mutation(() => Boolean, {
        description:
            "Forgets how far the current user is in a movie or series and removes it from `startedItems`. Watched episodes stay watched. Returns false if the user has not started it.",
    })
    async resetPlaybackProgress(@Args() { titleId }: ResetPlaybackProgressArgs, @ViewerId() viewerId: string): Promise<boolean> {
        return this.playbackStateService.reset(viewerId, titleId);
    }
}
