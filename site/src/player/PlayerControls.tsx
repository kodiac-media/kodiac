import { SvgUse } from "@src/common/helpers/SvgUse";
import { formatTime } from "@src/util/formatTime";
import type { ReactNode } from "react";
import { useIntl } from "react-intl";

import { AudioTrackMenu } from "./AudioTrackMenu";
import type { PlayerController, PlayerState } from "./PlayerController";
import styles from "./PlayerControls.module.scss";
import { Timeline } from "./Timeline";
import { SKIP_SECONDS } from "./usePlayerShortcuts";

interface PlayerControlsProps {
    controller: PlayerController;
    state: PlayerState;
    isFullscreen: boolean;
    onToggleFullscreen: () => void;
    isMenuOpen: boolean;
    onMenuOpenChange: (isOpen: boolean) => void;
}

export const PlayerControls = ({ controller, state, isFullscreen, onToggleFullscreen, isMenuOpen, onMenuOpenChange }: PlayerControlsProps) => {
    const intl = useIntl();
    const { isPlaying, isMuted, position, duration, file, audioStreamIndex } = state;
    const volume = isMuted ? 0 : state.volume;
    const audioStreams = file?.audioStreams.filter(({ isHidden }) => !isHidden) ?? [];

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
                        <AudioTrackMenu
                            streams={audioStreams}
                            selectedIndex={audioStreamIndex}
                            isOpen={isMenuOpen}
                            onOpenChange={onMenuOpenChange}
                            onSelect={controller.selectAudioTrack}
                        />
                    )}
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
    onClick: () => void;
    children?: ReactNode;
}

const ControlButton = ({ icon, label, onClick, children }: ControlButtonProps) => (
    <button type="button" className={styles.button} aria-label={label} title={label} onClick={onClick}>
        <SvgUse href={`/assets/icons/${icon}.svg#root`} width={28} height={28} />
        {children}
    </button>
);
