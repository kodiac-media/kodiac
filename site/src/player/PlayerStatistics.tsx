import { type ReactNode, useEffect, useState } from "react";
import { FormattedMessage, useIntl } from "react-intl";

import { getChannelName, getCodecName } from "./formatNames";
import type { PlayerController, PlayerState, PlayerStatistics as CurrentStatistics } from "./PlayerController";
import styles from "./PlayerStatistics.module.scss";

const UPDATE_INTERVAL_MS = 1000;
/** Long enough to contain several segments, because the browser loads them one after the other with pauses */
const TRANSFER_RATE_PERIOD_MS = 15_000;
/** With less, a transfer rate of zero means that the connection is stuck */
const ENOUGH_BUFFERED_SECONDS = 5;

const dynamicRangeNames = { sdr: "SDR", hdr10: "HDR10", hlg: "HLG", dolbyVision: "Dolby Vision" };

interface PlayerStatisticsProps {
    controller: PlayerController;
    state: PlayerState;
}

/** Technical details about the playback, updated every second */
export const PlayerStatistics = ({ controller, state }: PlayerStatisticsProps) => {
    const intl = useIntl();
    const statistics = useStatistics(controller);
    const { file, method } = state;
    const video = file?.videoStreams.at(0);
    const audio = file?.audioStreams.find(({ index }) => index === state.audioStreamIndex);
    if (!statistics || !method || !video) {
        return null;
    }

    const { conversion, transferRate, bufferedSeconds } = statistics;
    const isVideoConverted = method === "convertVideo";
    return (
        <section className={styles.root} aria-label={intl.formatMessage({ id: "player.statistics.title", defaultMessage: "Statistics for nerds" })}>
            <Group title={<FormattedMessage id="player.statistics.playback" defaultMessage="Playback" />}>
                <Row label={<FormattedMessage id="player.statistics.video" defaultMessage="Video" />}>
                    {!isVideoConverted ? (
                        <FormattedMessage id="player.statistics.unchanged" defaultMessage="Unchanged" />
                    ) : conversion?.videoEncoder === "nvidia" ? (
                        <FormattedMessage id="player.statistics.convertedByGpu" defaultMessage="Converted with the GPU" />
                    ) : conversion?.videoEncoder === "cpu" ? (
                        <FormattedMessage id="player.statistics.convertedByCpu" defaultMessage="Converted with the CPU" />
                    ) : (
                        <FormattedMessage id="player.statistics.converted" defaultMessage="Converted" />
                    )}
                </Row>
                {audio && (
                    <Row label={<FormattedMessage id="player.statistics.audio" defaultMessage="Audio" />}>
                        {state.isAudioConverted ? (
                            <FormattedMessage id="player.statistics.converted" defaultMessage="Converted" />
                        ) : (
                            <FormattedMessage id="player.statistics.unchanged" defaultMessage="Unchanged" />
                        )}
                    </Row>
                )}
                {conversion?.speed && (isVideoConverted || state.isAudioConverted) && (
                    <Row label={<FormattedMessage id="player.statistics.speed" defaultMessage="Speed" />}>
                        <FormattedMessage
                            id="player.statistics.speedValue"
                            defaultMessage="{speed, number, ::.#}× real time"
                            values={{ speed: conversion.speed }}
                        />
                    </Row>
                )}
            </Group>

            <Group title={<FormattedMessage id="player.statistics.original" defaultMessage="Original file" />}>
                <Row label={<FormattedMessage id="player.statistics.video" defaultMessage="Video" />}>
                    {getCodecName(video.codec)} · {video.width} × {video.height}
                    <br />
                    {video.frameRate && (
                        <>
                            <FormattedMessage
                                id="player.statistics.frameRate"
                                defaultMessage="{frameRate, number, ::.###} fps"
                                values={{ frameRate: video.frameRate }}
                            />
                            {" · "}
                        </>
                    )}
                    <FormattedMessage id="player.statistics.bitDepth" defaultMessage="{bitDepth, number} bit" values={{ bitDepth: video.bitDepth }} />
                    {" · "}
                    {dynamicRangeNames[video.dynamicRange]}
                </Row>
                {audio && (
                    <Row label={<FormattedMessage id="player.statistics.audio" defaultMessage="Audio" />}>
                        {getCodecName(audio.codec)} {getChannelName(audio.channels)}
                    </Row>
                )}
                {file?.bitRate && (
                    <Row label={<FormattedMessage id="player.statistics.bitRate" defaultMessage="Bit rate" />}>
                        <FormattedMessage
                            id="player.statistics.averageBitRate"
                            defaultMessage="{megabits, number, ::.#} Mbit/s on average"
                            values={{ megabits: file.bitRate / 1_000_000 }}
                        />
                    </Row>
                )}
            </Group>

            {method !== "directPlay" && (
                <Group title={<FormattedMessage id="player.statistics.received" defaultMessage="Received" />}>
                    <Row label={<FormattedMessage id="player.statistics.video" defaultMessage="Video" />}>
                        {getCodecName(isVideoConverted ? "h264" : video.codec)} · {statistics.width} × {statistics.height}
                    </Row>
                    {audio && (
                        <Row label={<FormattedMessage id="player.statistics.audio" defaultMessage="Audio" />}>
                            {state.isAudioConverted ? getCodecName("aac") : `${getCodecName(audio.codec)} ${getChannelName(audio.channels)}`}
                        </Row>
                    )}
                    {conversion?.bitRate && (
                        <Row label={<FormattedMessage id="player.statistics.bitRate" defaultMessage="Bit rate" />}>
                            <FormattedMessage
                                id="player.statistics.currentBitRate"
                                defaultMessage="{megabits, number, ::.#} Mbit/s in this part"
                                values={{ megabits: conversion.bitRate / 1_000_000 }}
                            />
                        </Row>
                    )}
                </Group>
            )}

            <Group title={<FormattedMessage id="player.statistics.loading" defaultMessage="Loading and display" />}>
                <Row label={<FormattedMessage id="player.statistics.buffer" defaultMessage="Buffer" />}>
                    <FormattedMessage
                        id="player.statistics.bufferValue"
                        defaultMessage="{seconds, number, ::.0} seconds ahead"
                        values={{ seconds: bufferedSeconds }}
                    />
                </Row>
                {transferRate !== null && (
                    <Row label={<FormattedMessage id="player.statistics.transferRate" defaultMessage="Download" />}>
                        {transferRate === 0 && bufferedSeconds > ENOUGH_BUFFERED_SECONDS ? (
                            <FormattedMessage id="player.statistics.transferPaused" defaultMessage="Paused, enough is loaded" />
                        ) : (
                            <FormattedMessage
                                id="player.statistics.transferRateValue"
                                defaultMessage="{megabits, number, ::.#} Mbit/s"
                                values={{ megabits: transferRate / 1_000_000 }}
                            />
                        )}
                    </Row>
                )}
                {conversion && (
                    <Row label={<FormattedMessage id="player.statistics.loaded" defaultMessage="Loaded in total" />}>
                        <FormattedMessage
                            id="player.statistics.loadedValue"
                            defaultMessage="{megabytes, number, ::.#} MB"
                            values={{ megabytes: conversion.sentBytes / 1_000_000 }}
                        />
                    </Row>
                )}
                <Row label={<FormattedMessage id="player.statistics.droppedFrames" defaultMessage="Dropped frames" />}>
                    <FormattedMessage
                        id="player.statistics.droppedFramesValue"
                        defaultMessage="{dropped, number} of {frames, number}"
                        values={{ frames: statistics.frames, dropped: statistics.droppedFrames }}
                    />
                </Row>
                <Row label={<FormattedMessage id="player.statistics.display" defaultMessage="Player size" />}>
                    {statistics.displayWidth} × {statistics.displayHeight}
                </Row>
            </Group>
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
        let isActive = true;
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
            const current = await controller.loadStatistics();
            if (isActive) {
                setStatistics({ ...current, transferRate: getTransferRate(current.conversion?.sentBytes) });
                timer = setTimeout(() => void update(), UPDATE_INTERVAL_MS);
            }
        };
        void update();
        return () => {
            isActive = false;
            clearTimeout(timer);
        };
    }, [controller]);

    return statistics;
}

const Group = ({ title, children }: { title: ReactNode; children: ReactNode }) => (
    <div className={styles.group}>
        <h2 className={styles.groupTitle}>{title}</h2>
        <dl className={styles.list}>{children}</dl>
    </div>
);

const Row = ({ label, children }: { label: ReactNode; children: ReactNode }) => (
    <div className={styles.row}>
        <dt className={styles.label}>{label}</dt>
        <dd className={styles.value}>{children}</dd>
    </div>
);
