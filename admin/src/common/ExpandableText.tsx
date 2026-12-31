import { Button } from "@dextinity/admin";
import { Typography } from "@mui/material";
import { styled } from "@mui/material/styles";
import { useEffect, useId, useRef, useState } from "react";
import { FormattedMessage } from "react-intl";

/** Shows the first three lines of a long text and a button for the rest */
export function ExpandableText({ children }: { children: string }) {
    const textId = useId();
    const textRef = useRef<HTMLParagraphElement>(null);
    const [isExpanded, setIsExpanded] = useState(false);
    const [isTooLong, setIsTooLong] = useState(false);

    useEffect(() => {
        const text = textRef.current;
        if (!text || isExpanded) {
            return;
        }
        const observer = new ResizeObserver(() => setIsTooLong(text.scrollHeight > text.clientHeight));
        observer.observe(text);
        return () => observer.disconnect();
    }, [children, isExpanded]);

    return (
        <Root>
            <Text id={textId} ref={textRef} isExpanded={isExpanded}>
                {children}
            </Text>
            {isTooLong && (
                <Button
                    variant="textDark"
                    sx={{ marginTop: 1, marginLeft: -2, paddingX: 2 }}
                    aria-expanded={isExpanded}
                    aria-controls={textId}
                    onClick={() => setIsExpanded(!isExpanded)}
                >
                    {isExpanded ? (
                        <FormattedMessage id="common.expandableText.less" defaultMessage="Show less" />
                    ) : (
                        <FormattedMessage id="common.expandableText.more" defaultMessage="Show more" />
                    )}
                </Button>
            )}
        </Root>
    );
}

const Root = styled("div")({
    maxWidth: "80ch",
});

const Text = styled(Typography, { shouldForwardProp: (prop) => prop !== "isExpanded" })<{ isExpanded: boolean }>(({ isExpanded }) => ({
    lineHeight: 1.65,
    ...(!isExpanded && {
        display: "-webkit-box",
        WebkitBoxOrient: "vertical",
        WebkitLineClamp: 3,
        overflow: "hidden",
    }),
}));
