import { RequiredPermission } from "@dextinity/cms-api";
import { Controller, Get, Headers, NotFoundException, Param, ParseIntPipe, Put, Res, UploadedFile, UseInterceptors } from "@nestjs/common";
import { getImageFormat, sendImage } from "@src/library/send-image";
import { TitleImageStorageService } from "@src/library/title-image-storage.service";
import { probeUploadedImage, UPLOADED_IMAGE_PATH, type UploadedImage, uploadInterceptor } from "@src/library/uploaded-image";
import type { Response } from "express";

/** Images of blocks. They have their own files, so that the preview can show an image before the block is saved. */
@Controller("site-images")
@RequiredPermission(["pageTree"], { skipScopeCheck: true })
export class SiteImagesController {
    constructor(private readonly titleImageStorageService: TitleImageStorageService) {}

    @Get(":file/:width")
    async image(
        @Param("file") file: string,
        @Param("width", ParseIntPipe) width: number,
        @Headers("accept") accept: string | undefined,
        @Res() response: Response,
    ): Promise<void> {
        const path = `/${file}`;
        if (!UPLOADED_IMAGE_PATH.test(path)) {
            throw new NotFoundException();
        }
        response.vary("Accept");
        await sendImage(() => this.titleImageStorageService.getImage(path, "logo", width, getImageFormat(accept)), width, response);
    }

    /** `PUT` instead of `POST`, because browsers don't let other websites send it without permission. */
    @Put()
    @UseInterceptors(uploadInterceptor)
    async uploadImage(@UploadedFile() file: UploadedImage | undefined): Promise<{ path: string; aspectRatio: number }> {
        const { buffer, aspectRatio, ...type } = probeUploadedImage(file, { allowSvg: true });
        return { path: await this.titleImageStorageService.storeUploaded(buffer, type), aspectRatio };
    }
}
