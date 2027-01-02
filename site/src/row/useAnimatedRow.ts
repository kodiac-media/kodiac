import { type RefObject, useEffect, useLayoutEffect, useRef, useState } from "react";

const DURATION = 350;

/**
 * Lets a row slide open when it gets its first item, and close when it loses the last one. The first load is not animated.
 * Returns the items to show: `undefined` while they load, and the last ones until the row is closed.
 */
export function useAnimatedRow<Item>(containerRef: RefObject<HTMLElement | null>, items: Item[] | undefined): Item[] | undefined {
    const [shownItems, setShownItems] = useState(items);
    const animationRef = useRef<Animation>(undefined);
    const hasItems = items && items.length > 0;
    const hadItemsRef = useRef(hasItems);

    if (items !== shownItems && (hasItems || shownItems === undefined)) {
        setShownItems(items);
    }

    useLayoutEffect(() => {
        const container = containerRef.current;
        const hadItems = hadItemsRef.current;
        hadItemsRef.current = hasItems;
        if (!container || hasItems === undefined || hadItems === undefined || hasItems === hadItems) {
            return;
        }
        const getKeyframe = () => {
            const { height, marginBottom, opacity } = getComputedStyle(container);
            return { height, marginBottom, opacity };
        };
        const closed = { height: "0px", marginBottom: "0px", opacity: "0" };
        // A click during the animation turns it around where it is
        const current = animationRef.current && getKeyframe();
        animationRef.current?.cancel();
        const open = getKeyframe();

        const isReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        const animation = container.animate([current ?? (hasItems ? closed : open), hasItems ? open : closed], {
            duration: isReduced ? 0 : DURATION,
            easing: "ease-in-out",
            // Stays closed until the items are removed
            fill: hasItems ? "none" : "forwards",
        });
        animationRef.current = animation;
        container.style.overflow = "clip";
        animation.onfinish = () => {
            if (hasItems) {
                animationRef.current = undefined;
                container.style.overflow = "";
            } else {
                setShownItems([]);
            }
        };
    }, [containerRef, hasItems]);

    useLayoutEffect(() => {
        if (shownItems?.length === 0 && animationRef.current) {
            animationRef.current.cancel();
            animationRef.current = undefined;
            if (containerRef.current) {
                containerRef.current.style.overflow = "";
            }
        }
    }, [containerRef, shownItems]);

    useEffect(() => () => animationRef.current?.cancel(), []);

    return shownItems;
}
