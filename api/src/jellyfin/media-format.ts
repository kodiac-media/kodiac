import type { MediaFile } from "@src/library/entities/media-file.entity";
import { extname } from "path";

type File = Pick<MediaFile, "path" | "container">;

const DOLBY_VISION_WITHOUT_FALLBACK = 5;
const DOLBY_VISION_WITH_TWO_LAYERS = 7;
/** ffmpeg has other names than Jellyfin. */
const containerNames: Record<string, string> = { matroska: "mkv", mpegts: "ts", asf: "wmv" };

/** Names that apps can use for the container. The first one is the best. */
export function getContainerNames({ container, path }: File): string[] {
    const extension = extname(path).slice(1).toLowerCase();
    const names = (container?.split(",") ?? []).map((name) => containerNames[name] ?? name);
    // ffmpeg does not distinguish it from Matroska, but browsers do
    const available = names.includes("mkv") && extension !== "webm" ? names.filter((name) => name !== "webm") : names;
    return [...new Set([...(available.includes(extension) ? [extension] : []), ...available])];
}

export function getVideoRangeType({ dynamicRange, dolbyVisionProfile }: MediaFile["videoStreams"][number]): string {
    switch (dynamicRange) {
        case "hdr10":
            return "HDR10";
        case "hlg":
            return "HLG";
        case "dolbyVision":
            return dolbyVisionProfile === DOLBY_VISION_WITHOUT_FALLBACK
                ? "DOVI"
                : dolbyVisionProfile === DOLBY_VISION_WITH_TWO_LAYERS
                  ? "DOVIWithEL"
                  : "DOVIWithHDR10";
        default:
            return "SDR";
    }
}
