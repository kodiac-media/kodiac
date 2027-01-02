import { SvgUse } from "@src/common/helpers/SvgUse";
import { formatTime } from "@src/util/formatTime";
import type { ReactNode } from "react";
import { useIntl } from "react-intl";

import { getChannelName, getCodecName, getLanguageName } from "./formatNames";
import type { PlayerController, PlayerState } from "./PlayerController";
import styles from "./PlayerControls.module.scss";
import { Timeline } from "./Timeline";
import { TrackMenu } from "./TrackMenu";
import { SKIP_SECONDS } from "./usePlayerShortcuts";

export type PlayerMenu = "audio" | "subtitles" | "quality";

interface PlayerControlsProps {
    controller: PlayerController;
    state: PlayerState;
    isFullscreen: boolean;
    onToggleFullscreen: () => void;
    openMenu: PlayerMenu | null;
    onOpenMenuChange: (menu: PlayerMenu | null) => void;
    areStatisticsOpen: boolean;
    onToggleStatistics: () => void;
}

export const PlayerControls = ({
    controller,
    state,
    isFullscreen,
    onToggleFullscreen,
    openMenu,
    onOpenMenuChange,
    areStatisticsOpen,
    onToggleStatistics,
}: PlayerControlsProps) => {
    const intl = useIntl();
    const { isPlaying, isMuted, position, duration, file, audioStreamIndex, subtitles = [], subtitleIndex, selectableHeights = [] } = state;
    const volume = isMuted ? 0 : state.volume;
    const audioStreams = file?.audioStreams.filter(({ isHidden }) => !isHidden) ?? [];

    const video = file?.videoStreams.at(0);
    const isOriginalConverted = state.method === "convertVideo" && !state.maxHeight;

    const getTrackName = (language: string | null, position: number) =>
        getLanguageName(language, intl.locale) ??
        intl.formatMessage({ id: "player.trackNumber", defaultMessage: "Track {number}" }, { number: position + 1 });

    return (
        <div className={styles.root}>
            <Timeline position={position} duration={duration} bufferedUntil={state.bufferedUntil} onSeek={controller.seekTo} />
            <div className={styles.buttons}>
                <ControlButton
                    icon={isPlaying ? "pause" : "play"}
                    label={
                        isPlaying
                            ? intl.formatMessage({ id: "player.pause", defaultMessage: "Pause" })
                            : intl.formatMessage({ id: "player.play", defaultMessage: "Play" })
                    }
                    onClick={controller.togglePlay}
                />
                <ControlButton
                    icon="skip-back"
                    label={intl.formatMessage({ id: "player.skipBack", defaultMessage: "{seconds} seconds back" }, { seconds: SKIP_SECONDS })}
                    onClick={() => controller.seekBy(-SKIP_SECONDS)}
                >
                    <span className={styles.seconds}>{SKIP_SECONDS}</span>
                </ControlButton>
                <ControlButton
                    icon="skip-forward"
                    label={intl.formatMessage({ id: "player.skipForward", defaultMessage: "{seconds} seconds forward" }, { seconds: SKIP_SECONDS })}
                    onClick={() => controller.seekBy(SKIP_SECONDS)}
                >
                    <span className={styles.seconds}>{SKIP_SECONDS}</span>
                </ControlButton>
                <div className={styles.volume}>
                    <ControlButton
                        icon={volume === 0 ? "volume-off" : "volume"}
                        label={
                            volume === 0
                                ? intl.formatMessage({ id: "player.unmute", defaultMessage: "Turn sound on" })
                                : intl.formatMessage({ id: "player.mute", defaultMessage: "Turn sound off" })
                        }
                        onClick={controller.toggleMuted}
                    />
                    <input
                        className={styles.volumeSlider}
                        type="range"
                        min={0}
                        max={1}
                        step={0.05}
                        value={volume}
                        style={{ "--value": `${volume * 100}%` }}
                        aria-label={intl.formatMessage({ id: "player.volume", defaultMessage: "Volume" })}
                        onChange={({ target }) => controller.setVolume(target.valueAsNumber)}
                    />
                </div>
                <span className={styles.time}>
                    {formatTime(position)} / {formatTime(duration)}
                </span>
                <div className={styles.end}>
                    {audioStreams.length > 1 && (
                        <TrackMenu
                            icon="audio-track"
                            label={intl.formatMessage({ id: "player.audioTrack", defaultMessage: "Audio track" })}
                            tracks={audioStreams.map(({ index, title, language, codec, channels }, position) => ({
                                index,
                                name: getTrackName(language, position),
                                details: [title, getCodecName(codec), getChannelName(channels)],
                            }))}
                            selectedIndex={audioStreamIndex ?? null}
                            isOpen={openMenu === "audio"}
                            onOpenChange={(isOpen) => onOpenMenuChange(isOpen ? "audio" : null)}
                            onSelect={(index) => index !== null && controller.selectAudioTrack(index)}
                        />
                    )}
                    {subtitles.length > 0 && (
                        <TrackMenu
                            icon="subtitles"
                            label={intl.formatMessage({ id: "player.subtitles", defaultMessage: "Subtitles" })}
                            tracks={[
                                { index: null, name: intl.formatMessage({ id: "player.subtitlesOff", defaultMessage: "Off" }) },
                                ...subtitles.map(({ index, title, language, isForced }, position) => ({
                                    index,
                                    name: getTrackName(language, position),
                                    details: [
                                        title,
                                        isForced && intl.formatMessage({ id: "player.forcedSubtitles", defaultMessage: "Only foreign languages" }),
                                    ],
                                })),
                            ]}
                            selectedIndex={subtitleIndex ?? null}
                            isOpen={openMenu === "subtitles"}
                            onOpenChange={(isOpen) => onOpenMenuChange(isOpen ? "subtitles" : null)}
                            onSelect={controller.selectSubtitle}
                        />
                    )}
                    {selectableHeights.length > 0 && (
                        <TrackMenu
                            icon="quality"
                            label={intl.formatMessage({ id: "player.quality", defaultMessage: "Quality" })}
                            tracks={[
                                {
                                    index: null,
                                    name: intl.formatMessage({ id: "player.originalQuality", defaultMessage: "Original" }),
                                    details: [
                                        video && `${video.width} × ${video.height}`,
                                        isOriginalConverted &&
                                            intl.formatMessage({ id: "player.convertedQuality", defaultMessage: "Converted for your device" }),
                                    ],
                                },
                                ...selectableHeights.map((height) => ({ index: height, name: `${height}p` })),
                            ]}
                            selectedIndex={state.maxHeight ?? null}
                            isOpen={openMenu === "quality"}
                            onOpenChange={(isOpen) => onOpenMenuChange(isOpen ? "quality" : null)}
                            onSelect={controller.selectQuality}
                        />
                    )}
                    <ControlButton
                        icon="statistics"
                        label={intl.formatMessage({ id: "player.statistics.title", defaultMessage: "Statistics for nerds" })}
                        isPressed={areStatisticsOpen}
                        onClick={onToggleStatistics}
                    />
                    <ControlButton
                        icon={isFullscreen ? "fullscreen-exit" : "fullscreen"}
                        label={
                            isFullscreen
                                ? intl.formatMessage({ id: "player.exitFullscreen", defaultMessage: "Exit fullscreen" })
                                : intl.formatMessage({ id: "player.fullscreen", defaultMessage: "Fullscreen" })
                        }
                        onClick={onToggleFullscreen}
                    />
                </div>
            </div>
        </div>
    );
};

interface ControlButtonProps {
    icon: string;
    label: string;
    /** Only for buttons that stay switched on */
    isPressed?: boolean;
    onClick: () => void;
    children?: ReactNode;
}

const ControlButton = ({ icon, label, isPressed, onClick, children }: ControlButtonProps) => (
    <button type="button" className={styles.button} aria-label={label} title={label} aria-pressed={isPressed} onClick={onClick}>
        <SvgUse href={`/assets/icons/${icon}.svg#root`} width={28} height={28} />
        {children}
    </button>
);
