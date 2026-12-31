import { SvgUse } from "@src/common/helpers/SvgUse";
import { useEffect, useId, useRef } from "react";
import { FormattedMessage, useIntl } from "react-intl";

import styles from "./AudioTrackMenu.module.scss";
import { getChannelName, getCodecName, getLanguageName } from "./formatNames";
import type { AudioStream } from "./playbackApi";
import controlStyles from "./PlayerControls.module.scss";

interface AudioTrackMenuProps {
    streams: AudioStream[];
    selectedIndex?: number | null;
    isOpen: boolean;
    onOpenChange: (isOpen: boolean) => void;
    onSelect: (index: number) => void;
}

export const AudioTrackMenu = ({ streams, selectedIndex, isOpen, onOpenChange, onSelect }: AudioTrackMenuProps) => {
    const intl = useIntl();
    const menuId = useId();
    const rootRef = useRef<HTMLDivElement>(null);
    const label = intl.formatMessage({ id: "player.audioTrack", defaultMessage: "Audio track" });

    useEffect(() => {
        if (!isOpen) {
            return;
        }
        const handlePointerDown = ({ target }: PointerEvent) => {
            if (!rootRef.current?.contains(target as Node)) {
                onOpenChange(false);
            }
        };
        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === "Escape") {
                onOpenChange(false);
                rootRef.current?.querySelector("button")?.focus();
            }
        };
        window.addEventListener("pointerdown", handlePointerDown);
        window.addEventListener("keydown", handleKeyDown);
        return () => {
            window.removeEventListener("pointerdown", handlePointerDown);
            window.removeEventListener("keydown", handleKeyDown);
        };
    }, [isOpen, onOpenChange]);

    return (
        <div className={styles.root} ref={rootRef}>
            <button
                type="button"
                className={controlStyles.button}
                aria-label={label}
                title={label}
                aria-expanded={isOpen}
                aria-controls={menuId}
                onClick={() => onOpenChange(!isOpen)}
            >
                <SvgUse href="/assets/icons/audio-track.svg#root" width={28} height={28} />
            </button>
            {isOpen && (
                <div className={styles.menu} id={menuId} role="group" aria-label={label}>
                    {streams.map(({ index, title, language, codec, channels }, position) => (
                        <button
                            key={index}
                            type="button"
                            className={styles.item}
                            aria-pressed={index === selectedIndex}
                            onClick={() => {
                                onSelect(index);
                                onOpenChange(false);
                            }}
                        >
                            <span className={styles.check}>
                                {index === selectedIndex && <SvgUse href="/assets/icons/check.svg#root" width={20} height={20} />}
                            </span>
                            <span>
                                {getLanguageName(language, intl.locale) ?? (
                                    <FormattedMessage
                                        id="player.audioTrackNumber"
                                        defaultMessage="Track {number}"
                                        values={{ number: position + 1 }}
                                    />
                                )}
                                <span className={styles.details}>
                                    {[title, getCodecName(codec), getChannelName(channels)].filter(Boolean).join(" · ")}
                                </span>
                            </span>
                        </button>
                    ))}
                </div>
            )}
        </div>
    );
};
