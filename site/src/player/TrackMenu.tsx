import { Tooltip } from "@src/common/components/Tooltip";
import { SvgUse } from "@src/common/helpers/SvgUse";
import { useEffect, useId, useRef } from "react";

import controlStyles from "./PlayerControls.module.scss";
import styles from "./TrackMenu.module.scss";

interface Track {
    /** `null` for an entry that turns the tracks off */
    index: number | null;
    name: string;
    details?: Array<string | null | false>;
}

interface TrackMenuProps {
    /** Name of the file in `/assets/icons` */
    icon: string;
    label: string;
    tracks: Track[];
    selectedIndex: number | null;
    isOpen: boolean;
    onOpenChange: (isOpen: boolean) => void;
    onSelect: (index: number | null) => void;
}

export const TrackMenu = ({ icon, label, tracks, selectedIndex, isOpen, onOpenChange, onSelect }: TrackMenuProps) => {
    const menuId = useId();
    const rootRef = useRef<HTMLDivElement>(null);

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
            <Tooltip text={label} isDisabled={isOpen}>
                <button
                    type="button"
                    className={controlStyles.button}
                    aria-label={label}
                    aria-expanded={isOpen}
                    aria-controls={menuId}
                    onClick={() => onOpenChange(!isOpen)}
                >
                    <SvgUse href={`/assets/icons/${icon}.svg#root`} width={28} height={28} />
                </button>
            </Tooltip>
            {isOpen && (
                <div className={styles.menu} id={menuId} role="group" aria-label={label}>
                    {tracks.map(({ index, name, details = [] }) => (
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
                                {name}
                                <span className={styles.details}>{details.filter(Boolean).join(" · ")}</span>
                            </span>
                        </button>
                    ))}
                </div>
            )}
        </div>
    );
};
