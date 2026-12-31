import { formatTime } from "@src/util/formatTime";
import { useRef, useState } from "react";
import { useIntl } from "react-intl";

import styles from "./Timeline.module.scss";

interface TimelineProps {
    position: number;
    duration: number;
    bufferedUntil: number;
    onSeek: (position: number) => void;
}

export const Timeline = ({ position, duration, bufferedUntil, onSeek }: TimelineProps) => {
    const intl = useIntl();
    const [draggedPosition, setDraggedPosition] = useState<number | null>(null);
    const isDragging = useRef(false);
    const value = draggedPosition ?? position;
    const getShare = (time: number) => (duration > 0 ? `${Math.min(time / duration, 1) * 100}%` : "0%");

    const finishDragging = () => {
        isDragging.current = false;
        if (draggedPosition !== null) {
            onSeek(draggedPosition);
            setDraggedPosition(null);
        }
    };

    return (
        <div className={styles.root} style={{ "--position": getShare(value), "--buffered": getShare(bufferedUntil) }}>
            {draggedPosition !== null && <span className={styles.tooltip}>{formatTime(draggedPosition)}</span>}
            <input
                className={styles.slider}
                type="range"
                min={0}
                max={duration || 1}
                step="any"
                value={value}
                disabled={duration === 0}
                aria-label={intl.formatMessage({ id: "player.position", defaultMessage: "Position" })}
                aria-valuetext={intl.formatMessage(
                    { id: "player.positionValue", defaultMessage: "{position} of {duration}" },
                    { position: formatTime(value), duration: formatTime(duration) },
                )}
                onPointerDown={({ currentTarget, pointerId }) => {
                    // The viewer can also release the slider outside of it
                    currentTarget.setPointerCapture(pointerId);
                    isDragging.current = true;
                }}
                onChange={({ target }) => {
                    // Jumps only once, when the viewer releases the slider
                    if (isDragging.current) {
                        setDraggedPosition(target.valueAsNumber);
                    } else {
                        onSeek(target.valueAsNumber);
                    }
                }}
                onPointerUp={finishDragging}
                onPointerCancel={finishDragging}
            />
        </div>
    );
};
