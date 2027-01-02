import { AffectedEntity, RequiredPermission } from "@dextinity/cms-api";
import { EntityManager } from "@mikro-orm/postgresql";
import {
    BadGatewayException,
    BadRequestException,
    Controller,
    Get,
    Headers,
    HttpCode,
    Logger,
    NotFoundException,
    Param,
    ParseEnumPipe,
    ParseIntPipe,
    ParseUUIDPipe,
    Put,
    Res,
    UploadedFile,
    UseInterceptors,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import dextinityConfig from "@src/dextinity-config.json";
import type { Response } from "express";
import probe from "probe-image-size";
import { pipeline } from "stream/promises";

import { Episode } from "./entities/episode.entity";
import { Language, TitleImageType } from "./entities/library.enums";
import { Season } from "./entities/season.entity";
import { Title } from "./entities/title.entity";
import { TitleTranslation } from "./entities/title-translation.entity";
import type { ImageType } from "./metadata/metadata-provider";
import { getOrCreateTranslation } from "./metadata/title-metadata.service";
import { type TitleImageContent, TitleImageStorageService } from "./title-image-storage.service";

const IMAGE_FILE = /^[\w-]+\.\w+$/;
const MAX_UPLOAD_SIZE = 20 * 1024 * 1024;
// `IMGPROXY_MAX_SRC_RESOLUTION`
const MAX_UPLOAD_PIXELS = 70_000_000;
const uploadTypes = ["jpg", "png", "webp"];
const imageTypes: Record<ImageType, ImageType> = { poster: "poster", backdrop: "backdrop", still: "still", logo: "logo" };
const allowedWidths = [...dextinityConfig.images.imageSizes, ...dextinityConfig.images.deviceSizes];

interface UploadedImage {
    buffer: Buffer;
}

const uploadInterceptor = FileInterceptor("file", { limits: { fileSize: MAX_UPLOAD_SIZE, files: 1 } });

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
        @Param("type", new ParseEnumPipe(imageTypes)) type: ImageType,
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
        await this.sendStoredImage(title?.getImagePath(type), type, { width, accept, response });
    }

    @Get(":id/logo/:language/:width")
    async logo(
        @Param("id", ParseUUIDPipe) id: string,
        @Param("language", new ParseEnumPipe(Language)) language: Language,
        @Param("width", ParseIntPipe) width: number,
        @Headers("accept") accept: string | undefined,
        @Res() response: Response,
    ): Promise<void> {
        const translation = await this.entityManager.findOne(TitleTranslation, { title: id, language });
        await this.sendStoredImage(translation?.logoPath, "logo", { width, accept, response });
    }

    @Get("seasons/:id/poster/:width")
    async seasonPoster(
        @Param("id", ParseUUIDPipe) id: string,
        @Param("width", ParseIntPipe) width: number,
        @Headers("accept") accept: string | undefined,
        @Res() response: Response,
    ): Promise<void> {
        const season = await this.entityManager.findOne(Season, id);
        await this.sendStoredImage(await season?.loadPosterPath(), "poster", { width, accept, response });
    }

    @Get("episodes/:id/still/:width")
    async episodeStill(
        @Param("id", ParseUUIDPipe) id: string,
        @Param("width", ParseIntPipe) width: number,
        @Headers("accept") accept: string | undefined,
        @Res() response: Response,
    ): Promise<void> {
        const episode = await this.entityManager.findOne(Episode, id);
        await this.sendStoredImage(episode?.stillPath, "still", { width, accept, response });
    }

    @Put(":id/logo/:language")
    @HttpCode(204)
    @AffectedEntity(Title)
    @UseInterceptors(uploadInterceptor)
    async uploadLogo(
        @Param("id", ParseUUIDPipe) id: string,
        @Param("language", new ParseEnumPipe(Language)) language: Language,
        @UploadedFile() file: UploadedImage | undefined,
    ): Promise<void> {
        const { path, aspectRatio } = await this.storeUploaded(file);
        const title = await this.entityManager.findOneOrFail(Title, id, { populate: ["translations"] });
        getOrCreateTranslation(this.entityManager, title, language).chooseLogo({ path, aspectRatio });
        await this.entityManager.flush();
    }

    /** `PUT` instead of `POST`, because browsers don't let other websites send it without permission. */
    @Put(":id/:type")
    @HttpCode(204)
    @AffectedEntity(Title)
    @UseInterceptors(uploadInterceptor)
    async uploadImage(
        @Param("id", ParseUUIDPipe) id: string,
        @Param("type", new ParseEnumPipe(TitleImageType)) type: TitleImageType,
        @UploadedFile() file: UploadedImage | undefined,
    ): Promise<void> {
        const { path } = await this.storeUploaded(file);
        const title = await this.entityManager.findOneOrFail(Title, id);
        title.chooseImage(type, path);
        await this.entityManager.flush();
    }

    @Put("seasons/:id/poster")
    @HttpCode(204)
    @AffectedEntity(Season)
    @UseInterceptors(uploadInterceptor)
    async uploadSeasonPoster(@Param("id", ParseUUIDPipe) id: string, @UploadedFile() file: UploadedImage | undefined): Promise<void> {
        const { path } = await this.storeUploaded(file);
        const season = await this.entityManager.findOneOrFail(Season, id);
        season.choosePoster(path);
        await this.entityManager.flush();
    }

    @Put("episodes/:id/still")
    @HttpCode(204)
    @AffectedEntity(Episode)
    @UseInterceptors(uploadInterceptor)
    async uploadEpisodeStill(@Param("id", ParseUUIDPipe) id: string, @UploadedFile() file: UploadedImage | undefined): Promise<void> {
        const { path } = await this.storeUploaded(file);
        const episode = await this.entityManager.findOneOrFail(Episode, id);
        episode.chooseStill(path);
        await this.entityManager.flush();
    }

    private async storeUploaded(file: UploadedImage | undefined): Promise<{ path: string; aspectRatio: number }> {
        const image = file && probe.sync(file.buffer);
        if (!image || !uploadTypes.includes(image.type) || image.width * image.height > MAX_UPLOAD_PIXELS) {
            throw new BadRequestException("Unsupported image");
        }
        const path = await this.titleImageStorageService.storeUploaded(file.buffer, { extension: image.type, contentType: image.mime });
        return { path, aspectRatio: image.width / image.height };
    }

    private async sendStoredImage(
        path: string | null | undefined,
        type: ImageType,
        { width, accept, response }: { width: number; accept: string | undefined; response: Response },
    ): Promise<void> {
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

        response.setHeader("cache-control", image.isTemporary ? "private, no-store" : "private, max-age=31536000, immutable");
        response.setHeader("content-type", image.contentType);
        try {
            await pipeline(image.stream, response);
        } catch (error) {
            // Browsers cancel images that are not visible anymore. After the start, an error can no longer change the response.
            this.logger.debug(error);
        }
    }
}
