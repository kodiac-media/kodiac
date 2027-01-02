import { SvgUse } from "@src/common/helpers/SvgUse";
import { type ReactNode, useEffect, useState } from "react";
import { FormattedMessage, FormattedNumber, useIntl } from "react-intl";

import { getChannelName, getCodecName } from "./formatNames";
import type { PlaybackSource } from "./playbackApi";
import type { PlayerController, PlayerState, PlayerStatistics as CurrentStatistics } from "./PlayerController";
import styles from "./PlayerStatistics.module.scss";

const UPDATE_INTERVAL_MS = 1000;
/** Long enough to contain several segments, because the browser loads them one after the other with pauses */
const TRANSFER_RATE_PERIOD_MS = 15_000;

const methodNames: Record<PlaybackSource["method"], ReactNode> = {
    directPlay: <FormattedMessage id="player.statistics.directPlay" defaultMessage="Unchanged file" />,
    remux: <FormattedMessage id="player.statistics.remux" defaultMessage="Video and audio unchanged, other container" />,
    convertAudio: <FormattedMessage id="player.statistics.convertAudio" defaultMessage="Audio is converted" />,
    convertVideo: <FormattedMessage id="player.statistics.convertVideo" defaultMessage="Video is converted" />,
};
const encoderNames = { cpu: "CPU", nvidia: "GPU (NVIDIA)" };
const dynamicRangeNames = { sdr: "SDR", hdr10: "HDR10", hlg: "HLG", dolbyVision: "Dolby Vision" };

interface PlayerStatisticsProps {
    controller: PlayerController;
    state: PlayerState;
    onClose: () => void;
}

/** Technical details about the playback, updated every second */
export const PlayerStatistics = ({ controller, state, onClose }: PlayerStatisticsProps) => {
    const intl = useIntl();
    const statistics = useStatistics(controller);
    const { file, method } = state;
    const video = file?.videoStreams.at(0);
    const audio = file?.audioStreams.find(({ index }) => index === state.audioStreamIndex);
    if (!statistics || !method || !video) {
        return null;
    }

    const { conversion, transferRate } = statistics;
    const bitRate = method === "directPlay" ? file?.bitRate : conversion?.bitRate;
    return (
        <section className={styles.root} aria-label={intl.formatMessage({ id: "player.statistics.title", defaultMessage: "Statistics for nerds" })}>
            <button
                type="button"
                className={styles.close}
                aria-label={intl.formatMessage({ id: "player.statistics.close", defaultMessage: "Close statistics" })}
                onClick={onClose}
            >
                <SvgUse href="/assets/icons/close.svg#root" width={18} height={18} />
            </button>
            <dl className={styles.list}>
                <Row label={<FormattedMessage id="player.statistics.method" defaultMessage="Playback" />}>{methodNames[method]}</Row>
                {conversion?.videoEncoder && (
                    <Row label={<FormattedMessage id="player.statistics.encoder" defaultMessage="Converted by" />}>
                        {encoderNames[conversion.videoEncoder]}
                    </Row>
                )}
                {conversion?.speed && (
                    <Row label={<FormattedMessage id="player.statistics.speed" defaultMessage="Conversion speed" />}>
                        <FormattedMessage
                            id="player.statistics.speedValue"
                            defaultMessage="{speed, number, ::.#}× playback speed"
                            values={{ speed: conversion.speed }}
                        />
                    </Row>
                )}
                <Row label={<FormattedMessage id="player.statistics.original" defaultMessage="Original video" />}>
                    {[getCodecName(video.codec), video.profile, `${video.width} × ${video.height}`].filter(Boolean).join(" · ")}
                    <br />
                    {video.frameRate && (
                        <>
                            <FormattedNumber value={video.frameRate} maximumFractionDigits={3} /> fps ·{" "}
                        </>
                    )}
                    {video.bitDepth} bit · {dynamicRangeNames[video.dynamicRange]}
                </Row>
                {file?.bitRate && (
                    <Row label={<FormattedMessage id="player.statistics.originalBitRate" defaultMessage="Original bit rate" />}>
                        <BitRate value={file.bitRate} />
                    </Row>
                )}
                <Row label={<FormattedMessage id="player.statistics.picture" defaultMessage="Received video" />}>
                    {getCodecName(method === "convertVideo" ? "h264" : video.codec)} · {statistics.width} × {statistics.height}
                </Row>
                {bitRate && (
                    <Row label={<FormattedMessage id="player.statistics.bitRate" defaultMessage="Received bit rate" />}>
                        <BitRate value={bitRate} />
                    </Row>
                )}
                {audio && (
                    <Row label={<FormattedMessage id="player.statistics.audio" defaultMessage="Audio" />}>
                        {getCodecName(audio.codec)} {getChannelName(audio.channels)}
                        {state.isAudioConverted && ` → ${getCodecName("aac")}`}
                    </Row>
                )}
                <Row label={<FormattedMessage id="player.statistics.display" defaultMessage="Player size" />}>
                    {statistics.displayWidth} × {statistics.displayHeight}
                </Row>
                {transferRate !== null && (
                    <Row label={<FormattedMessage id="player.statistics.transferRate" defaultMessage="Transfer rate" />}>
                        <BitRate value={transferRate} />
                    </Row>
                )}
                {conversion && (
                    <Row label={<FormattedMessage id="player.statistics.loaded" defaultMessage="Loaded" />}>
                        <FormattedNumber value={conversion.sentBytes / 1_000_000} maximumFractionDigits={1} /> MB
                    </Row>
                )}
                <Row label={<FormattedMessage id="player.statistics.buffer" defaultMessage="Buffer" />}>
                    <FormattedNumber value={statistics.bufferedSeconds} minimumFractionDigits={1} maximumFractionDigits={1} /> s
                </Row>
                <Row label={<FormattedMessage id="player.statistics.frames" defaultMessage="Frames" />}>
                    <FormattedMessage
                        id="player.statistics.framesValue"
                        defaultMessage="{frames, number}, {dropped, number} dropped"
                        values={{ frames: statistics.frames, dropped: statistics.droppedFrames }}
                    />
                </Row>
            </dl>
        </section>
    );
};

interface Statistics extends CurrentStatistics {
    /** Average of the last seconds, in bits per second. `null` if it is not known. */
    transferRate: number | null;
}

function useStatistics(controller: PlayerController): Statistics | null {
    const [statistics, setStatistics] = useState<Statistics | null>(null);

    useEffect(() => {
        const lifetime = new AbortController();
        let timer: ReturnType<typeof setTimeout>;
        let samples: { time: number; sentBytes: number }[] = [];

        const getTransferRate = (sentBytes?: number): number | null => {
            const time = performance.now();
            const previous = samples.at(-1);
            if (sentBytes === undefined || (previous && sentBytes < previous.sentBytes)) {
                samples = []; // Another playback has started, for example with another quality
            }
            if (sentBytes === undefined) {
                return null;
            }
            samples = [...samples.filter((sample) => time - sample.time <= TRANSFER_RATE_PERIOD_MS), { time, sentBytes }];
            const first = samples[0];
            return time > first.time ? ((sentBytes - first.sentBytes) * 8000) / (time - first.time) : null;
        };

        const update = async () => {
            const current = await controller.loadStatistics(lifetime.signal);
            if (!lifetime.signal.aborted) {
                setStatistics({ ...current, transferRate: getTransferRate(current.conversion?.sentBytes) });
                timer = setTimeout(() => void update(), UPDATE_INTERVAL_MS);
            }
        };
        void update();
        return () => {
            lifetime.abort();
            clearTimeout(timer);
        };
    }, [controller]);

    return statistics;
}

const Row = ({ label, children }: { label: ReactNode; children: ReactNode }) => (
    <div className={styles.row}>
        <dt className={styles.label}>{label}</dt>
        <dd className={styles.value}>{children}</dd>
    </div>
);

const BitRate = ({ value }: { value: number }) => (
    <>
        <FormattedNumber value={value / 1_000_000} maximumFractionDigits={1} /> Mbit/s
    </>
);
