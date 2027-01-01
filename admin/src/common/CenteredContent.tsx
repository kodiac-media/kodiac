import { useTheme } from "@mui/material";
import { styled } from "@mui/material/styles";
import { type ReactNode, useLayoutEffect, useRef, useState } from "react";

const MIN_HEIGHT = 240;

/** Fills the page from its position to the bottom of the window and shows the content in the middle. For loading, empty and error states. */
export function CenteredContent({ children }: { children: ReactNode }) {
    const ref = useRef<HTMLDivElement>(null);
    const [top, setTop] = useState(0);
    const bottomSpacing = useTheme().spacing(4);

    useLayoutEffect(() => {
        const element = ref.current;
        if (!element?.parentElement) {
            return;
        }
        const updateTop = () => {
            // Inactive tabs are rendered without a size
            if (element.offsetParent) {
                setTop(element.getBoundingClientRect().top + window.scrollY);
            }
        };
        updateTop();
        // The position changes when a tab becomes active or an alert appears above
        const observer = new ResizeObserver(updateTop);
        observer.observe(element);
        observer.observe(element.parentElement);
        return () => observer.disconnect();
    }, []);

    return (
        <Root ref={ref} style={{ height: `calc(100vh - ${top}px - ${bottomSpacing})` }}>
            {children}
        </Root>
    );
}

const Root = styled("div")({
    display: "flex",
    flexDirection: "column",
    justifyContent: "center",
    minHeight: MIN_HEIGHT,
});
