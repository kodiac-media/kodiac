import { RequiredPermission } from "@dextinity/cms-api";
import { EntityManager } from "@mikro-orm/postgresql";
import {
    BadGatewayException,
    Controller,
    Get,
    Headers,
    Logger,
    NotFoundException,
    Param,
    ParseEnumPipe,
    ParseIntPipe,
    ParseUUIDPipe,
    Res,
} from "@nestjs/common";
import dextinityConfig from "@src/dextinity-config.json";
import type { Response } from "express";
import { pipeline } from "stream/promises";

import { TitleImageType } from "./entities/library.enums";
import { Title } from "./entities/title.entity";
import { type TitleImageContent, TitleImageStorageService } from "./title-image-storage.service";

const IMAGE_FILE = /^[\w-]+\.\w+$/;
const allowedWidths = [...dextinityConfig.images.imageSizes, ...dextinityConfig.images.deviceSizes];

@Controller("title-images")
@RequiredPermission(["library"], { skipScopeCheck: true })
export class TitleImagesController {
    private readonly logger = new Logger(TitleImagesController.name);

    constructor(
        private readonly entityManager: EntityManager,
        private readonly titleImageStorageService: TitleImageStorageService,
    ) {}

    @Get("candidates/:type/:file/:width")
    async candidateImage(
        @Param("type", new ParseEnumPipe(TitleImageType)) type: TitleImageType,
        @Param("file") file: string,
        @Param("width", ParseIntPipe) width: number,
        @Res() response: Response,
    ): Promise<void> {
        // The file is part of the URL that is loaded, so it must not lead to another path
        if (!IMAGE_FILE.test(file)) {
            throw new NotFoundException();
        }
        // Not stored, because most candidates are not chosen
        await this.sendImage(() => this.titleImageStorageService.loadFromProvider(`/${file}`, type, width), width, response);
    }

    @Get(":id/:type/:width")
    async image(
        @Param("id", ParseUUIDPipe) id: string,
        @Param("type", new ParseEnumPipe(TitleImageType)) type: TitleImageType,
        @Param("width", ParseIntPipe) width: number,
        @Headers("accept") accept: string | undefined,
        @Res() response: Response,
    ): Promise<void> {
        const title = await this.entityManager.findOne(Title, id);
        const path = type === TitleImageType.poster ? title?.posterPath : title?.backdropPath;
        if (!path) {
            throw new NotFoundException();
        }
        const format = accept?.includes("image/avif") ? "avif" : "webp";
        response.vary("Accept");
        await this.sendImage(() => this.titleImageStorageService.getImage(path, type, width, format), width, response);
    }

    private async sendImage(getImage: () => Promise<TitleImageContent>, width: number, response: Response): Promise<void> {
        if (!allowedWidths.includes(width)) {
            throw new NotFoundException();
        }

        let image: TitleImageContent;
        try {
            image = await getImage();
        } catch (error) {
            this.logger.error("Cannot load a title image", error);
            throw new BadGatewayException();
        }

        response.setHeader("cache-control", "private, max-age=31536000, immutable");
        response.setHeader("content-type", image.contentType);
        try {
            await pipeline(image.stream, response);
        } catch (error) {
            // Browsers cancel images that are not visible anymore. After the start, an error can no longer change the response.
            this.logger.debug(error);
        }
    }
}
