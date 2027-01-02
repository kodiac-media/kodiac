import { EntityManager } from "@mikro-orm/postgresql";
import { Get, NotFoundException, Param, Req, Res } from "@nestjs/common";
import { Episode } from "@src/library/entities/episode.entity";
import { Library } from "@src/library/entities/library.entity";
import type { Language } from "@src/library/entities/library.enums";
import { Season } from "@src/library/entities/season.entity";
import { Title } from "@src/library/entities/title.entity";
import { getTitleLogo } from "@src/library/get-title-logo";
import type { ImageType } from "@src/library/metadata/metadata-provider";
import { getImageFormat, sendImage } from "@src/library/send-image";
import { TitleImageStorageService } from "@src/library/title-image-storage.service";
import type { Request, Response } from "express";

import { getImageWidth } from "./image-width";
import { ImageRoute, JellyfinController } from "./jellyfin.guard";
import { ItemIdPipe, RequestLanguage } from "./jellyfin-items.controller";
import { JellyfinItemsService } from "./jellyfin-items.service";

interface ItemImage {
    path: string | null | undefined;
    type: ImageType;
}

const aspectRatios: Record<ImageType, number> = { poster: 2 / 3, backdrop: 16 / 9, still: 16 / 9, logo: 5 / 2 };

@JellyfinController()
export class JellyfinImagesController {
    constructor(
        private readonly entityManager: EntityManager,
        private readonly itemsService: JellyfinItemsService,
        private readonly titleImageStorageService: TitleImageStorageService,
    ) {}

    @Get(["Items/:itemId/Images/:imageType", "Items/:itemId/Images/:imageType/:index"])
    @ImageRoute()
    async image(
        @Param("itemId", ItemIdPipe) id: string,
        @Param("imageType") imageType: string,
        @RequestLanguage() language: Language,
        @Req() request: Request,
        @Res() response: Response,
    ): Promise<void> {
        const image = await this.findImage(id, imageType.toLowerCase(), language);
        const path = image?.path;
        if (!image || !path) {
            throw new NotFoundException();
        }
        const width = getImageWidth(request.query, aspectRatios[image.type]);
        response.vary("Accept");
        response.vary("Accept-Language");
        await sendImage(
            () => this.titleImageStorageService.getImage(path, image.type, width, getImageFormat(request.get("accept"))),
            width,
            response,
        );
    }

    private async findImage(id: string, imageType: string, language: Language): Promise<ItemImage | null> {
        const title = await this.entityManager.findOne(Title, id, { populate: ["translations"] });
        if (title) {
            switch (imageType) {
                case "primary":
                    return { path: title.posterPath, type: "poster" };
                case "backdrop":
                case "thumb":
                    return { path: title.backdropPath, type: "backdrop" };
                case "logo":
                    return { path: getTitleLogo(title.translations.getItems(), language)?.path, type: "logo" };
                default:
                    return null;
            }
        }
        if (imageType !== "primary") {
            return null;
        }
        const season = await this.entityManager.findOne(Season, id);
        if (season) {
            return { path: await season.loadPosterPath(), type: "poster" };
        }
        const episode = await this.entityManager.findOne(Episode, id);
        if (episode) {
            return { path: episode.stillPath, type: "still" };
        }
        const library = await this.entityManager.findOne(Library, id);
        return library && { path: (await this.itemsService.findBanner(library))?.backdropPath, type: "backdrop" };
    }
}
