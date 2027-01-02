import { BadGatewayException, Logger, NotFoundException } from "@nestjs/common";
import dextinityConfig from "@src/dextinity-config.json";
import type { Response } from "express";
import { pipeline } from "stream/promises";

import type { TitleImageContent, TitleImageFormat } from "./title-image-storage.service";

const logger = new Logger("sendImage");
const allowedWidths = [...dextinityConfig.images.imageSizes, ...dextinityConfig.images.deviceSizes];

export function getImageFormat(accept: string | undefined): TitleImageFormat {
    return accept?.includes("image/avif") ? "avif" : "webp";
}

export async function sendImage(getImage: () => Promise<TitleImageContent>, width: number, response: Response): Promise<void> {
    if (!allowedWidths.includes(width)) {
        throw new NotFoundException();
    }

    let image: TitleImageContent;
    try {
        image = await getImage();
    } catch (error) {
        logger.error("Cannot load an image", error);
        throw new BadGatewayException();
    }

    response.setHeader("cache-control", image.isTemporary ? "private, no-store" : "private, max-age=31536000, immutable");
    response.setHeader("content-type", image.contentType);
    try {
        await pipeline(image.stream, response);
    } catch (error) {
        // Browsers cancel images that are not visible anymore. After the start, an error can no longer change the response.
        logger.debug(error);
    }
}
