"use client";

import { usePreview } from "@dextinity/site-nextjs";
import { useGlobalScrollSpeed } from "@src/util/animations/useGlobalScrollSpeed";
import { useScrolledToPageBottom } from "@src/util/animations/useScrolledToPageBottom";
import { useWindowSize } from "@src/util/useWindowSize";
import clsx from "clsx";
import { type PropsWithChildren, useEffect, useRef, useState } from "react";

import styles from "./AnimateBoxInOnScroll.module.scss";

const animationDuration = 500;

interface AnimateBoxInOnScrollProps {
    direction?: "top" | "right" | "bottom" | "left";
    offset?: number;
    delay?: number;
    className?: string;
}

export function AnimateBoxInOnScroll({
    children,
    direction = undefined,
    offset = 200,
    delay = 0,
    className,
    ...props
}: PropsWithChildren<AnimateBoxInOnScrollProps>) {
    const refScrollContainer = useRef<HTMLDivElement | null>(null);
    const [triggerAnimation, setTriggerAnimation] = useState<boolean>(false);
    const { previewType } = usePreview();
    const windowSize = useWindowSize();
    const scrollSpeed = useGlobalScrollSpeed();
    const scrolledToPageBottom = useScrolledToPageBottom();

    // Dynamic delay and animation duration for speedup animation on faster scrolling
    const dynamicDelay = scrollSpeed > 4 ? delay / (scrollSpeed / 4) : delay;
    const dynamicAnimationDuration = scrollSpeed > 4 ? Math.min(animationDuration / (scrollSpeed / 4), 200) : animationDuration;

    // Show immediately if element is already in view on page load
    useEffect(() => {
        const scrollContainer = refScrollContainer.current;
        if (!scrollContainer || previewType === "BlockPreview") {
            return;
        }

        const rect = scrollContainer.getBoundingClientRect();
        if (rect.top < window.innerHeight && rect.bottom > 0) {
            setTriggerAnimation(true);
        }
        // Mount-only: only the initial-in-view state should trigger this; re-running on prop changes would re-fire the animation.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // The bottom rootMargin below is negative, so the trigger line sits above the viewport bottom. A block that only
    // ever reaches that band — the last one above a short footer — would never intersect and stay hidden for good.
    useEffect(() => {
        if (!scrolledToPageBottom || previewType === "BlockPreview") {
            return;
        }
        setTriggerAnimation(true);
    }, [scrolledToPageBottom, previewType]);

    useEffect(() => {
        const scrollContainer = refScrollContainer.current;
        // Once the animation has run the element never reverts, so it does not need to stay observed. Without this the
        // observer of every already-animated box is torn down and rebuilt on each scroll-speed and viewport change.
        if (!scrollContainer || previewType === "BlockPreview" || triggerAnimation) {
            return;
        }

        // Dynamic offset for trigger animation earlier on faster scrolling
        const dynamicOffsetScrollSpeed = Math.min(scrollSpeed > 2 ? scrollSpeed * 10 : 0, 300);
        // Dynamic offset page height for adjusting offset relative to page height
        const dynamicOffsetPageHeight = windowSize ? (windowSize?.height / 2.5) * -1 + offset : offset;
        const triggerAnimationOffset = dynamicOffsetScrollSpeed + dynamicOffsetPageHeight;

        const observer = new IntersectionObserver(
            (entries) => {
                entries.forEach((entry) => {
                    if (entry.isIntersecting) {
                        setTriggerAnimation(true);
                    }
                });
            },
            {
                rootMargin: `0px 0px ${direction === "bottom" ? triggerAnimationOffset + 40 : direction === "top" ? triggerAnimationOffset - 40 : triggerAnimationOffset}px 0px`,
                threshold: 0,
            },
        );

        observer.observe(scrollContainer);

        return () => {
            if (scrollContainer) {
                observer.unobserve(scrollContainer);
            }
        };
    }, [offset, previewType, direction, windowSize, scrollSpeed, triggerAnimation]);

    // Set CSS variable for delay and duration
    const style = {
        "--animation-delay": `${dynamicDelay ?? 0}ms`,
        "--animation-duration": `${dynamicAnimationDuration ?? 0}ms`,
        "--animation-transform-duration": `${dynamicAnimationDuration ? dynamicAnimationDuration * 2 : 0}ms`,
    } as React.CSSProperties;

    return (
        <div className={clsx(className)}>
            <div
                ref={refScrollContainer}
                onFocus={() => {
                    setTriggerAnimation(true);
                }}
                className={clsx(
                    styles.scrollContainer,
                    direction === "left" && styles.fromLeft,
                    direction === "right" && styles.fromRight,
                    direction === "top" && styles.fromTop,
                    direction === "bottom" && styles.fromBottom,
                    (previewType === "BlockPreview" || triggerAnimation) && styles.animate,
                )}
                style={style}
                {...props}
            >
                {children}
            </div>
        </div>
    );
}
