import { VideoQuality } from "./dto/title-file-summary.object";

// Movies are often cropped to a wider format, so either the width or the height has to fit
const minimumSizes = [
    { quality: VideoQuality.uhd, width: 3200, height: 1800 },
    { quality: VideoQuality.fullHd, width: 1800, height: 1000 },
    { quality: VideoQuality.hd, width: 1200, height: 700 },
];

/** From worst to best */
export const videoQualities = Object.values(VideoQuality);

export function getVideoQuality(video: { width: number; height: number }): VideoQuality {
    return minimumSizes.find(({ width, height }) => video.width >= width || video.height >= height)?.quality ?? VideoQuality.sd;
}

/** SQL for the index in `videoQualities` of a row in `MediaFile` */
export const videoQualityRankSql = `case
    when "videoStreams"->0 is null then null
    ${minimumSizes
        .map(
            ({ quality, width, height }) =>
                `when ("videoStreams"->0->>'width')::int >= ${width} or ("videoStreams"->0->>'height')::int >= ${height} then ${videoQualities.indexOf(quality)}`,
        )
        .join("\n    ")}
    else ${videoQualities.indexOf(VideoQuality.sd)}
end`;
