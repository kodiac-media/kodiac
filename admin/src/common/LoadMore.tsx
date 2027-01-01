import { useEffect, useRef } from "react";

const DISTANCE = "1200px";

/** At the end of a scrollable list. Calls `onVisible` before the user reaches it. Needs another `key` for the next call. */
export function LoadMore({ onVisible }: { onVisible: () => void }) {
    const ref = useRef<HTMLDivElement>(null);
    const onVisibleRef = useRef(onVisible);
    useEffect(() => {
        onVisibleRef.current = onVisible;
    });

    useEffect(() => {
        const element = ref.current;
        if (!element) {
            return;
        }
        const observer = new IntersectionObserver(
            ([{ isIntersecting }]) => {
                if (isIntersecting) {
                    observer.disconnect();
                    onVisibleRef.current();
                }
            },
            // The margin only applies to the element that scrolls
            { root: getScrollParent(element), rootMargin: DISTANCE },
        );
        observer.observe(element);
        return () => observer.disconnect();
    }, []);

    return <div ref={ref} />;
}

function getScrollParent(element: HTMLElement): HTMLElement | null {
    for (let parent = element.parentElement; parent; parent = parent.parentElement) {
        if (["auto", "scroll"].includes(getComputedStyle(parent).overflowY)) {
            return parent;
        }
    }
    return null;
}
