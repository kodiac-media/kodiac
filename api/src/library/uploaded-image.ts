import { randomUUID } from "crypto";
import { basename } from "path";

// Images of TMDB never contain a hyphen
const PREFIX = "upload-";

export function createUploadedImagePath(extension: string): string {
    return `/${PREFIX}${randomUUID()}.${extension}`;
}

/** Uploaded images exist only in the blob storage, all others can be loaded again from the metadata provider. */
export function isUploadedImage(path: string | null | undefined): path is string {
    return path != null && basename(path).startsWith(PREFIX);
}
