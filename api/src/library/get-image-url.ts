import type { Config } from "@src/config/config";
import { basename } from "path";

// Increase it when browsers have to request all images again, for example after a change of the size or quality. Stored images keep
// the previous one, so `TitleImageStorageService` needs new file names too.
const IMAGE_FORMAT_VERSION = 3;

/** The version changes with the image and `IMAGE_FORMAT_VERSION`, so that browsers can cache the response for a long time. */
export function getImageUrl({ apiUrl }: Config, route: string, path: string | null | undefined, width: number): string | null {
    return path ? `${apiUrl}/title-images/${route}/${width}?version=${IMAGE_FORMAT_VERSION}-${encodeURIComponent(basename(path))}` : null;
}
