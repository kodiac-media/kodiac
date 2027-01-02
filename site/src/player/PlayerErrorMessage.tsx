import { Button } from "@src/common/components/Button";
import { Typography } from "@src/common/components/Typography";
import type { ReactNode } from "react";
import { FormattedMessage } from "react-intl";

import { getCodecName } from "./formatNames";
import type { PlaybackFile } from "./playbackApi";
import type { PlayerError } from "./PlayerController";
import styles from "./PlayerErrorMessage.module.scss";

interface PlayerErrorMessageProps {
    error: PlayerError;
    onRetry: () => void;
}

export const PlayerErrorMessage = ({ error, onRetry }: PlayerErrorMessageProps) => {
    const canRetry = error.type !== "format";
    return (
        <div className={styles.root} role="alert">
            <Typography variant="headline550" bottomSpacing>
                <FormattedMessage id="player.error.title" defaultMessage="This video cannot be played" />
            </Typography>
            <Typography>{getExplanation(error)}</Typography>
            {error.type === "format" && error.file && <FormatDetails file={error.file} />}
            {canRetry && (
                <Button className={styles.button} onClick={onRetry}>
                    <FormattedMessage id="player.error.retry" defaultMessage="Try again" />
                </Button>
            )}
        </div>
    );
};

const FormatDetails = ({ file: { videoStreams, audioStreams } }: { file: PlaybackFile }) => {
    const video = videoStreams.at(0);
    const audioCodecs = Array.from(new Set(audioStreams.map(({ codec }) => getCodecName(codec))));
    if (!video) {
        return null;
    }
    return (
        <Typography variant="paragraph200" className={styles.details}>
            <FormattedMessage
                id="player.error.format"
                defaultMessage="Format: {codec}, {bitDepth} bit, {width} × {height}"
                values={{ codec: getCodecName(video.codec), bitDepth: video.bitDepth, width: String(video.width), height: String(video.height) }}
            />
            {audioCodecs.length > 0 && ` · ${audioCodecs.join(", ")}`}
        </Typography>
    );
};

function getExplanation(error: PlayerError): ReactNode {
    switch (error.type) {
        case "busy":
            return (
                <FormattedMessage
                    id="player.error.busy"
                    defaultMessage="Too many videos are being converted at the moment. Please try again in a few minutes."
                />
            );
        case "fileMissing":
            return <FormattedMessage id="player.error.fileMissing" defaultMessage="The file does not exist anymore or cannot be reached." />;
        case "playback":
            return <FormattedMessage id="player.error.playback" defaultMessage="The playback was interrupted. The file may be damaged." />;
        case "unreachable":
            return <FormattedMessage id="player.error.unreachable" defaultMessage="Kodiac cannot be reached. Please check your connection." />;
        case "format":
            return getFormatExplanation(error);
    }
}

function getFormatExplanation({ problem, file }: Extract<PlayerError, { type: "format" }>): ReactNode {
    const codec = getCodecName(file?.videoStreams.at(0)?.codec ?? "");
    switch (problem) {
        case "noFile":
            return <FormattedMessage id="player.error.noFile" defaultMessage="There is no file with a video for this title." />;
        case "videoCodec":
            return (
                <FormattedMessage
                    id="player.error.videoCodec"
                    defaultMessage="Your device or browser does not support the video format {codec}. Try another device or browser."
                    values={{ codec }}
                />
            );
        case "videoProfile":
            return (
                <FormattedMessage
                    id="player.error.videoProfile"
                    defaultMessage="Your device or browser supports {codec}, but not this variant with its color depth. Try another device or browser."
                    values={{ codec }}
                />
            );
        case "resolution":
            return (
                <FormattedMessage id="player.error.resolution" defaultMessage="The resolution of the video is too high for your device or browser." />
            );
        case "dolbyVision":
            return (
                <FormattedMessage
                    id="player.error.dolbyVision"
                    defaultMessage="The video only contains a Dolby Vision picture, and your device or browser cannot show it in the right colors."
                />
            );
        case "container":
            return (
                <FormattedMessage id="player.error.container" defaultMessage="Your device or browser supports neither this type of file nor HLS." />
            );
        case "audioCodec":
            return (
                <FormattedMessage
                    id="player.error.audioCodec"
                    defaultMessage="Kodiac cannot convert the sound of this video for your device or browser."
                />
            );
        case "transcodingNotAllowed":
            return (
                <FormattedMessage
                    id="player.error.transcodingNotAllowed"
                    defaultMessage="Your device or browser can only play this video after transcoding, and that is turned off on this server."
                />
            );
    }
}
