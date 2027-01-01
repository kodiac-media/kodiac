import { Button } from "@dextinity/admin";
import { Paper, Typography } from "@mui/material";
import { styled } from "@mui/material/styles";
import { ExpandableText } from "@src/common/ExpandableText";
import { LoadingImage } from "@src/common/LoadingImage";
import type { ReactNode } from "react";
import { FormattedMessage } from "react-intl";

import { Facts } from "../Facts";
import { TitlePoster } from "./TitlePoster";

/** Widths of the image in the `srcSet` */
type BannerUrls = Record<1200 | 2048 | 2560 | 3840, string | null>;

// Loads twice the displayed width on large screens, because the scaled-down image looks sharper there
const bannerSizes = "(min-width: 900px) 200vw, 100vw";

interface MediaHeadProps {
    bannerUrls: BannerUrls;
    /** Shown on the banner */
    bannerAction?: ReactNode;
    posterUrl: string | null;
    facts: ReactNode;
    /** `null` shows that there is no description, without the prop nothing is shown. */
    overview?: string | null;
}

/** The same head for movies, series, seasons and episodes */
export function MediaHead({ bannerUrls, bannerAction, posterUrl, facts, overview }: MediaHeadProps) {
    const bannerUrl = bannerUrls[1200];

    return (
        <Root variant="outlined">
            {bannerUrl && (
                <>
                    <Banner>
                        <LoadingImage
                            isDark
                            // Faces are mostly in the upper half
                            objectPosition="50% 30%"
                            src={bannerUrl}
                            srcSet={Object.entries(bannerUrls)
                                .map(([width, url]) => `${url} ${width}w`)
                                .join(", ")}
                            sizes={bannerSizes}
                        />
                    </Banner>
                    <BannerAction>{bannerAction}</BannerAction>
                </>
            )}
            <Content>
                <Poster isOverlapping={Boolean(bannerUrl)}>
                    <TitlePoster url={posterUrl} width="100%" />
                </Poster>
                <Texts>
                    <Facts>{facts}</Facts>
                    {overview ? (
                        <ExpandableText key={overview}>{overview}</ExpandableText>
                    ) : (
                        overview !== undefined && (
                            <Typography color="textSecondary">
                                <FormattedMessage id="library.title.noOverview" defaultMessage="No description" />
                            </Typography>
                        )
                    )}
                </Texts>
            </Content>
        </Root>
    );
}

const Root = styled(Paper)(({ theme }) => ({
    position: "relative",
    marginBottom: theme.spacing(6),
    overflow: "hidden",
}));

const Banner = styled("div")(({ theme }) => ({
    position: "relative",
    aspectRatio: "16 / 9",
    backgroundColor: theme.palette.grey[900],
    [theme.breakpoints.up("md")]: {
        aspectRatio: "auto",
        height: "clamp(300px, 24vw, 520px)",
    },
}));

const BannerAction = styled("div")(({ theme }) => ({
    position: "absolute",
    top: theme.spacing(3),
    right: theme.spacing(3),
}));

const Content = styled("div")(({ theme }) => ({
    display: "flex",
    gap: theme.spacing(4),
    padding: theme.spacing(4),
    [theme.breakpoints.up("md")]: {
        gap: theme.spacing(6),
        padding: theme.spacing(5),
    },
}));

const Poster = styled("div", { shouldForwardProp: (prop) => prop !== "isOverlapping" })<{ isOverlapping: boolean }>(({ theme, isOverlapping }) => ({
    position: "relative",
    flexShrink: 0,
    alignSelf: "flex-start",
    width: 96,
    borderRadius: theme.shape.borderRadius,
    [theme.breakpoints.up("md")]: { width: 160 },
    ...(isOverlapping && {
        marginTop: theme.spacing(-14),
        boxShadow: `0 0 0 4px ${theme.palette.background.paper}`,
        [theme.breakpoints.up("md")]: { width: 160, marginTop: theme.spacing(-22) },
    }),
}));

const Texts = styled("div")(({ theme }) => ({
    display: "flex",
    flex: 1,
    flexDirection: "column",
    gap: theme.spacing(4),
    minWidth: 0,
}));

export const BannerButton = styled(Button)({
    // Readable on every image
    backgroundColor: "rgba(0, 0, 0, 0.6)",
    "&:hover": { backgroundColor: "rgba(0, 0, 0, 0.8)" },
});
