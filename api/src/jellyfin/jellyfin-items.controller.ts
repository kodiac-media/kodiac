import { createParamDecorator, type ExecutionContext, Get, Injectable, NotFoundException, Param, type PipeTransform, Req } from "@nestjs/common";
import { Language } from "@src/library/entities/library.enums";
import type { Request } from "express";

import { getClientInfo } from "./credentials";
import { getGenreItem } from "./genres";
import { fromJellyfinId } from "./ids";
import { type ItemsQuery as ParsedItemsQuery, parseItemsQuery } from "./items-query";
import { JellyfinController } from "./jellyfin.guard";
import type { JellyfinItem } from "./jellyfin-item.mapper";
import { type ItemsPage, JellyfinItemsService } from "./jellyfin-items.service";
import { JellyfinPlaybackService } from "./jellyfin-playback.service";
import { getQueryValue } from "./query";

const emptyPage: ItemsPage = { Items: [], TotalRecordCount: 0, StartIndex: 0 };

const ItemsQuery = createParamDecorator((_data: unknown, context: ExecutionContext) =>
    parseItemsQuery(context.switchToHttp().getRequest<Request>().query),
);

const EpisodesParent = createParamDecorator((_data: unknown, context: ExecutionContext): string | null | undefined => {
    const seasonId = getQueryValue(context.switchToHttp().getRequest<Request>().query, "seasonId");
    return seasonId && fromJellyfinId(seasonId);
});

/** Apps don't send their language in any other way. */
export const RequestLanguage = createParamDecorator((_data: unknown, context: ExecutionContext): Language => {
    const language = context.switchToHttp().getRequest<Request>().acceptsLanguages(Language.en, Language.de);
    return language === Language.de ? Language.de : Language.en;
});

@Injectable()
export class ItemIdPipe implements PipeTransform<string, string> {
    transform(value: string): string {
        const id = fromJellyfinId(value);
        if (!id) {
            throw new NotFoundException();
        }
        return id;
    }
}

@JellyfinController()
export class JellyfinItemsController {
    constructor(
        private readonly itemsService: JellyfinItemsService,
        private readonly playbackService: JellyfinPlaybackService,
    ) {}

    @Get(["UserViews", "Users/:userId/Views", "Library/MediaFolders"])
    libraries(): Promise<ItemsPage> {
        return this.itemsService.findLibraries();
    }

    @Get(["Items", "Users/:userId/Items"])
    items(@ItemsQuery() query: ParsedItemsQuery, @RequestLanguage() language: Language): Promise<ItemsPage> {
        return this.itemsService.find(query, language);
    }

    @Get(["Items/Latest", "Users/:userId/Items/Latest"])
    latest(@ItemsQuery() query: ParsedItemsQuery, @RequestLanguage() language: Language): Promise<JellyfinItem[]> {
        return this.itemsService.findLatest(query, language);
    }

    @Get(["Items/Filters", "Items/Filters2"])
    async filters(@ItemsQuery() { parentId }: ParsedItemsQuery): Promise<object> {
        const genres = (await this.itemsService.findGenres(parentId)).map(getGenreItem);
        return { Genres: genres.map(({ Name }) => Name), Tags: [], OfficialRatings: [], Years: [] };
    }

    @Get("Genres")
    async genres(@ItemsQuery() { parentId }: ParsedItemsQuery): Promise<object> {
        const items = (await this.itemsService.findGenres(parentId)).map((genre) => ({ ...getGenreItem(genre), Type: "Genre" }));
        return { Items: items, TotalRecordCount: items.length, StartIndex: 0 };
    }

    /** Kodiac does not know any of them, but the apps ask for them. */
    @Get(["Persons", "Studios", "Items/:itemId/Similar", "Items/:itemId/Collections"])
    nothing(): ItemsPage {
        return emptyPage;
    }

    @Get(["Items/:itemId/SpecialFeatures", "Items/:itemId/LocalTrailers"])
    noExtras(): object[] {
        return [];
    }

    @Get(["Items/:itemId", "Users/:userId/Items/:itemId"])
    async item(@Param("itemId", ItemIdPipe) id: string, @RequestLanguage() language: Language, @Req() request: Request): Promise<JellyfinItem> {
        const item = orNotFound(await this.itemsService.findItem(id, language));
        // The apps choose the version and the tracks before they ask how to play it
        return item.MediaType === "Video"
            ? { ...item, MediaSources: await this.playbackService.findMediaSources(id, getClientInfo(request).token ?? "") }
            : item;
    }

    @Get("Shows/:seriesId/Seasons")
    async seasons(@Param("seriesId", ItemIdPipe) id: string, @RequestLanguage() language: Language): Promise<ItemsPage> {
        return orNotFound(await this.itemsService.findSeasonsOfSeries(id, language));
    }

    @Get("Shows/:seriesId/Episodes")
    episodes(
        @Param("seriesId", ItemIdPipe) seriesId: string,
        @EpisodesParent() seasonId: string | null | undefined,
        @ItemsQuery() query: ParsedItemsQuery,
        @RequestLanguage() language: Language,
    ): Promise<ItemsPage> {
        return this.itemsService.find({ ...query, kinds: ["Episode"], parentId: seasonId === undefined ? seriesId : seasonId }, language);
    }
}

function orNotFound<Value>(value: Value | null): Value {
    if (value === null) {
        throw new NotFoundException();
    }
    return value;
}
