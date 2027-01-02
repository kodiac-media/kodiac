import { Body, createParamDecorator, Delete, type ExecutionContext, Get, HttpCode, HttpStatus, NotFoundException, Param, Post } from "@nestjs/common";
import type { Language } from "@src/library/entities/library.enums";
import type { Request } from "express";

import { fromJellyfinId } from "./ids";
import { type ItemsQuery, parseItemsQuery } from "./items-query";
import { JellyfinController } from "./jellyfin.guard";
import { ItemIdPipe, RequestLanguage } from "./jellyfin-items.controller";
import { type ItemsPage, JellyfinItemsService } from "./jellyfin-items.service";
import { JellyfinPlaybackService } from "./jellyfin-playback.service";
import { JellyfinUserDataService } from "./jellyfin-user-data.service";
import { JellyfinWatchService, type PlaybackReport } from "./jellyfin-watch.service";
import { getQueryBoolean, getQueryValue } from "./query";

type NextUpQuery = Parameters<JellyfinWatchService["findNextUp"]>[0];

const StartedQuery = createParamDecorator((_data: unknown, context: ExecutionContext) =>
    parseItemsQuery(context.switchToHttp().getRequest<Request>().query),
);

const NextUpQuery = createParamDecorator((_data: unknown, context: ExecutionContext): NextUpQuery => {
    const { query } = context.switchToHttp().getRequest<Request>();
    const { offset, limit } = parseItemsQuery(query);
    const seriesId = getQueryValue(query, "seriesId");
    const watchedSince = new Date(getQueryValue(query, "nextUpDateCutoff") ?? NaN);
    return {
        offset,
        limit,
        seriesId: seriesId === undefined ? undefined : fromJellyfinId(seriesId),
        watchedSince: Number.isNaN(watchedSince.getTime()) ? undefined : watchedSince,
        withStarted: getQueryBoolean(query, "enableResumable") ?? true,
    };
});

/** What has been watched, and how it continues */
@JellyfinController()
export class JellyfinWatchController {
    constructor(
        private readonly itemsService: JellyfinItemsService,
        private readonly playbackService: JellyfinPlaybackService,
        private readonly userDataService: JellyfinUserDataService,
        private readonly watchService: JellyfinWatchService,
    ) {}

    @Get(["UserItems/Resume", "Users/:userId/Items/Resume"])
    started(@StartedQuery() query: ItemsQuery, @RequestLanguage() language: Language): Promise<ItemsPage> {
        return this.watchService.findStarted(query.kinds, query, language);
    }

    @Get("Shows/NextUp")
    nextUp(@NextUpQuery() query: NextUpQuery, @RequestLanguage() language: Language): Promise<ItemsPage> {
        return this.watchService.findNextUp(query, language);
    }

    @Get(["UserItems/:itemId/UserData", "Users/:userId/Items/:itemId/UserData"])
    async userData(@Param("itemId", ItemIdPipe) id: string, @RequestLanguage() language: Language): Promise<unknown> {
        const [item] = await this.itemsService.findByIds([id], language);
        if (!item) {
            throw new NotFoundException();
        }
        return item.UserData;
    }

    @Post(["UserPlayedItems/:itemId", "Users/:userId/PlayedItems/:itemId"])
    @HttpCode(HttpStatus.OK)
    markWatched(@Param("itemId", ItemIdPipe) id: string, @RequestLanguage() language: Language): Promise<unknown> {
        return this.setWatched(id, true, language);
    }

    @Delete(["UserPlayedItems/:itemId", "Users/:userId/PlayedItems/:itemId"])
    markUnwatched(@Param("itemId", ItemIdPipe) id: string, @RequestLanguage() language: Language): Promise<unknown> {
        return this.setWatched(id, false, language);
    }

    /** The position follows with the next reports. */
    @Post(["Sessions/Playing", "Sessions/Playing/Ping"])
    @HttpCode(HttpStatus.NO_CONTENT)
    playbackStarted(): void {
        // Nothing to store
    }

    @Post("Sessions/Playing/Progress")
    @HttpCode(HttpStatus.NO_CONTENT)
    progress(@Body() report: PlaybackReport): Promise<void> {
        return this.watchService.report(report);
    }

    @Post("Sessions/Playing/Stopped")
    @HttpCode(HttpStatus.NO_CONTENT)
    async stopped(@Body() report: PlaybackReport): Promise<void> {
        await this.watchService.report(report);
        await this.playbackService.stop(report.PlaySessionId);
    }

    private async setWatched(id: string, isWatched: boolean, language: Language): Promise<unknown> {
        if (!(await this.userDataService.setWatched(id, isWatched))) {
            throw new NotFoundException();
        }
        return this.userData(id, language);
    }
}
