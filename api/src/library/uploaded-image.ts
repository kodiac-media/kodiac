import { BadRequestException } from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { randomUUID } from "crypto";
import { basename } from "path";
import probe from "probe-image-size";

// Images of TMDB never contain a hyphen
const PREFIX = "upload-";
const MAX_SIZE = 20 * 1024 * 1024;
// `IMGPROXY_MAX_SRC_RESOLUTION`
const MAX_PIXELS = 70_000_000;
const pixelImageTypes = ["jpg", "png", "webp"];

export const UPLOADED_IMAGE_PATH = /^\/upload-[0-9a-f-]+\.\w+$/;

export interface UploadedImage {
    buffer: Buffer;
}

export const uploadInterceptor = FileInterceptor("file", { limits: { fileSize: MAX_SIZE, files: 1 } });

export function probeUploadedImage(file: UploadedImage | undefined, { allowSvg = false } = {}) {
    const image = file && probe.sync(file.buffer);
    if (!image || !(pixelImageTypes.includes(image.type) || (allowSvg && image.type === "svg")) || image.width * image.height > MAX_PIXELS) {
        throw new BadRequestException("Unsupported image");
    }
    return { buffer: file.buffer, extension: image.type, contentType: image.mime, aspectRatio: image.width / image.height };
}

export function createUploadedImagePath(extension: string): string {
    return `/${PREFIX}${randomUUID()}.${extension}`;
}

/** Uploaded images exist only in the blob storage, all others can be loaded again from the metadata provider. */
export function isUploadedImage(path: string | null | undefined): path is string {
    return path != null && basename(path).startsWith(PREFIX);
}
