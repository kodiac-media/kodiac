import { AffectedEntity, RequiredPermission } from "@dextinity/cms-api";
import { EntityManager } from "@mikro-orm/postgresql";
import {
    Controller,
    Get,
    Headers,
    HttpCode,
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
import type { Response } from "express";

import { Episode } from "./entities/episode.entity";
import { Language, TitleImageType } from "./entities/library.enums";
import { Season } from "./entities/season.entity";
import { Title } from "./entities/title.entity";
import { TitleTranslation } from "./entities/title-translation.entity";
import type { ImageType } from "./metadata/metadata-provider";
import { getOrCreateTranslation } from "./metadata/title-metadata.service";
import { getImageFormat, sendImage } from "./send-image";
import { TitleImageStorageService } from "./title-image-storage.service";
import { probeUploadedImage, type UploadedImage, uploadInterceptor } from "./uploaded-image";

const IMAGE_FILE = /^[\w-]+\.\w+$/;
const imageTypes: Record<ImageType, ImageType> = { poster: "poster", backdrop: "backdrop", still: "still", logo: "logo" };

@Controller("title-images")
@RequiredPermission(["library"], { skipScopeCheck: true })
export class TitleImagesController {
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
        await sendImage(() => this.titleImageStorageService.loadFromProvider(`/${file}`, type, width), width, response);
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

    @Get(":id/thumbnail/:language/:width")
    async thumbnail(
        @Param("id", ParseUUIDPipe) id: string,
        @Param("language", new ParseEnumPipe(Language)) language: Language,
        @Param("width", ParseIntPipe) width: number,
        @Headers("accept") accept: string | undefined,
        @Res() response: Response,
    ): Promise<void> {
        const translation = await this.entityManager.findOne(TitleTranslation, { title: id, language });
        await this.sendStoredImage(translation?.thumbnailPath, "backdrop", { width, accept, response });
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

    @Put(":id/thumbnail/:language")
    @HttpCode(204)
    @AffectedEntity(Title)
    @UseInterceptors(uploadInterceptor)
    async uploadThumbnail(
        @Param("id", ParseUUIDPipe) id: string,
        @Param("language", new ParseEnumPipe(Language)) language: Language,
        @UploadedFile() file: UploadedImage | undefined,
    ): Promise<void> {
        const { path } = await this.storeUploaded(file);
        const title = await this.entityManager.findOneOrFail(Title, id, { populate: ["translations"] });
        getOrCreateTranslation(this.entityManager, title, language).chooseThumbnail(path);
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
        const { buffer, aspectRatio, ...type } = probeUploadedImage(file);
        return { path: await this.titleImageStorageService.storeUploaded(buffer, type), aspectRatio };
    }

    private async sendStoredImage(
        path: string | null | undefined,
        type: ImageType,
        { width, accept, response }: { width: number; accept: string | undefined; response: Response },
    ): Promise<void> {
        if (!path) {
            throw new NotFoundException();
        }
        response.vary("Accept");
        await sendImage(() => this.titleImageStorageService.getImage(path, type, width, getImageFormat(accept)), width, response);
    }
}
