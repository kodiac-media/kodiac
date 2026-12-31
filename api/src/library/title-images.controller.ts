import { Extension, ImgproxyService, RequiredPermission, ResizingType } from "@dextinity/cms-api";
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
import { Readable } from "stream";
import { pipeline } from "stream/promises";

import { Title } from "./entities/title.entity";
import { MetadataProvider } from "./metadata/metadata-provider";

enum TitleImageType {
    poster = "poster",
    backdrop = "backdrop",
}

// Supported by imgproxy, but missing in the enum
const AVIF = "avif" as Extension;
const IMAGE_FILE = /^[\w-]+\.\w+$/;
const TIMEOUT_MS = 30_000;
const allowedWidths = [...dextinityConfig.images.imageSizes, ...dextinityConfig.images.deviceSizes];

@Controller("title-images")
@RequiredPermission(["library"], { skipScopeCheck: true })
export class TitleImagesController {
    private readonly logger = new Logger(TitleImagesController.name);

    constructor(
        private readonly entityManager: EntityManager,
        private readonly imgproxyService: ImgproxyService,
        private readonly metadataProvider: MetadataProvider,
    ) {}

    @Get("candidates/:file/:width")
    async candidatePoster(
        @Param("file") file: string,
        @Param("width", ParseIntPipe) width: number,
        @Headers("accept") accept: string | undefined,
        @Res() response: Response,
    ): Promise<void> {
        // The file is part of the URL that is loaded, so it must not lead to another path
        if (!IMAGE_FILE.test(file)) {
            throw new NotFoundException();
        }
        await this.sendImage(`/${file}`, TitleImageType.poster, width, accept, response);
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
        await this.sendImage(path, type, width, accept, response);
    }

    private async sendImage(path: string, type: TitleImageType, width: number, accept: string | undefined, response: Response): Promise<void> {
        if (!allowedWidths.includes(width)) {
            throw new NotFoundException();
        }

        const imgproxyPath = this.imgproxyService
            .builder()
            .resize(ResizingType.FIT, width)
            // Without it, imgproxy compresses AVIF much more
            .quality()
            .format(accept?.includes("image/avif") ? AVIF : Extension.WEBP)
            .generateUrl(this.metadataProvider.getImageUrl(path, type, width));
        const image = await fetch(this.imgproxyService.getSignedUrl(imgproxyPath), { signal: AbortSignal.timeout(TIMEOUT_MS) });
        if (!image.ok || !image.body) {
            this.logger.error(`imgproxy responded with ${image.status} for the ${type} ${path}`);
            throw new BadGatewayException();
        }

        response.vary("Accept");
        response.setHeader("cache-control", "private, max-age=31536000, immutable");
        response.setHeader("content-type", image.headers.get("content-type") ?? "application/octet-stream");
        await pipeline(Readable.fromWeb(image.body), response);
    }
}
