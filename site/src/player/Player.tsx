"use client";
import { SvgUse } from "@src/common/helpers/SvgUse";
import clsx from "clsx";
import Link from "next/link";
import { type PointerEvent, useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useIntl } from "react-intl";

import { LoadingIndicator } from "./LoadingIndicator";
import { NextEpisode } from "./NextEpisode";
import styles from "./Player.module.scss";
import { PlayerController, type PlayerState } from "./PlayerController";
import { PlayerControls, type PlayerMenu } from "./PlayerControls";
import { PlayerErrorMessage } from "./PlayerErrorMessage";
import { EDITION_PARAMETER, RESTART_PARAMETER } from "./playerParameters";
import { PlayerStatistics } from "./PlayerStatistics";
import { SoundNotice } from "./SoundNotice";
import { useControlsVisibility } from "./useControlsVisibility";
import { useFullscreen } from "./useFullscreen";
import { usePlayerShortcuts } from "./usePlayerShortcuts";

export interface PlayerProps {
    itemId: string;
    title: string;
    subtitle?: string;
    backHref: string;
    nextEpisode?: { href: string; name: string };
}

export const Player = (props: PlayerProps) => {
    const { itemId } = props;
    const [controller, setController] = useState<PlayerController | null>(null);
    // In development, React calls `videoRef` twice, and the first call removes the parameter
    const startsFromBeginning = useRef(false);

    const videoRef = useCallback(
        (video: HTMLVideoElement) => {
            const url = new URL(window.location.href);
            startsFromBeginning.current ||= url.searchParams.has(RESTART_PARAMETER);
            const newController = new PlayerController(video, {
                itemId,
                edition: url.searchParams.get(EDITION_PARAMETER) ?? undefined,
                startsFromBeginning: startsFromBeginning.current,
            });
            setController(newController);
            // Reloading the page continues at the last position
            url.searchParams.delete(RESTART_PARAMETER);
            window.history.replaceState(null, "", url);
            return () => newController.destroy();
        },
        [itemId],
    );

    return <PlayerView {...props} controller={controller} videoRef={videoRef} />;
};

const subscribeToNothing = () => () => undefined;
const getNothing = () => null;

interface PlayerViewProps extends PlayerProps {
    controller: PlayerController | null;
    videoRef: (video: HTMLVideoElement) => () => void;
}

const PlayerView = ({ controller, videoRef, title, subtitle, backHref, nextEpisode }: PlayerViewProps) => {
    const intl = useIntl();
    const rootRef = useRef<HTMLDivElement>(null);
    const state = useSyncExternalStore<PlayerState | null>(controller?.subscribe ?? subscribeToNothing, controller?.getState ?? getNothing);
    const { isFullscreen, toggleFullscreen } = useFullscreen(rootRef);
    const [openMenu, setOpenMenu] = useState<PlayerMenu | null>(null);
    const [showStatistics, setShowStatistics] = useState(false);

    const details = subtitle ?? state?.file?.edition;
    const isFailed = state?.status === "failed";
    const mustShowControls = !state?.isPlaying || openMenu !== null;
    const { areControlsVisible, showControls, hideControls } = useControlsVisibility(mustShowControls);
    usePlayerShortcuts({ controller: isFailed ? null : controller, toggleFullscreen, onKeyDown: showControls });

    useEffect(() => controller?.setSubtitlesRaised(areControlsVisible), [controller, areControlsVisible]);

    // The page behind the player must not scroll
    useEffect(() => {
        document.documentElement.classList.add(styles.noScroll);
        return () => document.documentElement.classList.remove(styles.noScroll);
    }, []);

    const handleVideoPointerUp = ({ pointerType, button }: PointerEvent) => {
        if (pointerType === "mouse") {
            if (button === 0) {
                controller?.togglePlay();
            }
        } else if (areControlsVisible && !mustShowControls) {
            hideControls();
        } else {
            showControls();
        }
    };

    return (
        <div
            ref={rootRef}
            className={clsx(styles.root, !areControlsVisible && !isFailed && styles.isIdle)}
            onPointerMove={({ pointerType }) => pointerType === "mouse" && showControls()}
        >
            <video
                ref={videoRef}
                className={clsx(styles.video, isFailed && styles.isHidden)}
                playsInline
                preload="auto"
                onPointerUp={handleVideoPointerUp}
                onDoubleClick={toggleFullscreen}
            />
            {(!state || state.isWaiting) && <LoadingIndicator />}

            <div className={styles.header}>
                <Link
                    className={styles.backLink}
                    href={backHref}
                    replace
                    aria-label={intl.formatMessage({ id: "player.close", defaultMessage: "Close player" })}
                >
                    <SvgUse href="/assets/icons/arrow-left.svg#root" width={24} height={24} />
                </Link>
                <div className={styles.names}>
                    <h1 className={styles.title}>{title}</h1>
                    {details && <p className={styles.subtitle}>{details}</p>}
                </div>
                {!isFailed && (
                    <button
                        type="button"
                        className={styles.statisticsButton}
                        aria-pressed={showStatistics}
                        aria-label={intl.formatMessage({ id: "player.statistics.title", defaultMessage: "Statistics for nerds" })}
                        title={intl.formatMessage({ id: "player.statistics.title", defaultMessage: "Statistics for nerds" })}
                        onClick={() => setShowStatistics(!showStatistics)}
                    >
                        <SvgUse href="/assets/icons/info.svg#root" width={24} height={24} />
                    </button>
                )}
            </div>

            {controller && state && (
                <>
                    {state.error && <PlayerErrorMessage error={state.error} onRetry={controller.retry} />}
                    {state.status === "ready" && state.file?.audioStreams.length === 0 && <SoundNotice />}
                    {!isFailed && showStatistics && (
                        <PlayerStatistics controller={controller} state={state} onClose={() => setShowStatistics(false)} />
                    )}
                    {!isFailed && nextEpisode && <NextEpisode state={state} {...nextEpisode} />}
                    {!isFailed && (
                        <div className={styles.controls} onFocus={showControls}>
                            <PlayerControls
                                controller={controller}
                                state={state}
                                isFullscreen={isFullscreen}
                                onToggleFullscreen={toggleFullscreen}
                                openMenu={openMenu}
                                onOpenMenuChange={setOpenMenu}
                            />
                        </div>
                    )}
                </>
            )}
        </div>
    );
};
