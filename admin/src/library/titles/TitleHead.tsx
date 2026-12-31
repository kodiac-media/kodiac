import { gql } from "@apollo/client";
import { Paper, Typography } from "@mui/material";
import { styled } from "@mui/material/styles";
import { ExpandableText } from "@src/common/ExpandableText";
import { FormattedMessage } from "react-intl";

import { Fact, Facts } from "../Facts";
import type { GQLTitleHeadFragment } from "./TitleHead.generated";
import { TitlePoster } from "./TitlePoster";

export const titleBackdropFragment = gql`
    fragment TitleBackdrop on Title {
        smallBackdropUrl: backdropUrl(width: 1080)
        backdropUrl(width: 2048)
        largeBackdropUrl: backdropUrl(width: 3840)
    }
`;

export const titleHeadFragment = gql`
    fragment TitleHead on Title {
        type
        originalName
        overview(language: $language)
        runtimeMinutes
        posterUrl(width: 320)
        ...TitleBackdrop
        translations {
            id
            language
            genres
        }
        episodeCount
        files {
            id
        }
    }
    ${titleBackdropFragment}
`;

interface TitleHeadProps {
    title: GQLTitleHeadFragment;
    language: string;
}

export function TitleHead({ title, language }: TitleHeadProps) {
    const {
        type,
        originalName,
        overview,
        runtimeMinutes,
        posterUrl,
        smallBackdropUrl,
        backdropUrl,
        largeBackdropUrl,
        translations,
        episodeCount,
        files,
    } = title;
    const isMovie = type === "movie";
    const getGenres = (wanted: string) => translations.find((translation) => translation.language === wanted)?.genres ?? [];
    const genres = getGenres(language).length > 0 ? getGenres(language) : getGenres("en");

    return (
        <Root variant="outlined">
            {backdropUrl && (
                <Banner
                    src={backdropUrl}
                    srcSet={`${smallBackdropUrl} 1080w, ${backdropUrl} 2048w, ${largeBackdropUrl} 3840w`}
                    sizes="100vw"
                    alt=""
                />
            )}
            <Content>
                <Poster isOverlapping={Boolean(backdropUrl)}>
                    <TitlePoster url={posterUrl} width="100%" />
                </Poster>
                <Texts>
                    <Facts>
                        {runtimeMinutes && (
                            <Fact label={<FormattedMessage id="library.title.runtime" defaultMessage="Running time" />}>
                                {isMovie ? (
                                    <Runtime minutes={runtimeMinutes} />
                                ) : (
                                    <FormattedMessage
                                        id="library.title.runtimePerEpisode"
                                        defaultMessage="{minutes} min per episode"
                                        values={{ minutes: runtimeMinutes }}
                                    />
                                )}
                            </Fact>
                        )}
                        {genres.length > 0 && (
                            <Fact label={<FormattedMessage id="library.title.genres" defaultMessage="Genres" />}>{genres.join(", ")}</Fact>
                        )}
                        {originalName && (
                            <Fact label={<FormattedMessage id="library.title.originalName" defaultMessage="Original title" />}>{originalName}</Fact>
                        )}
                        {isMovie ? (
                            <Fact label={<FormattedMessage id="library.title.files" defaultMessage="Files" />}>{files.length}</Fact>
                        ) : (
                            <Fact label={<FormattedMessage id="library.title.episodes" defaultMessage="Episodes" />}>{episodeCount}</Fact>
                        )}
                    </Facts>
                    {overview ? (
                        <ExpandableText key={overview}>{overview}</ExpandableText>
                    ) : (
                        <Typography color="textSecondary">
                            <FormattedMessage id="library.title.noOverview" defaultMessage="No description" />
                        </Typography>
                    )}
                </Texts>
            </Content>
        </Root>
    );
}

function Runtime({ minutes }: { minutes: number }) {
    return minutes < 60 ? (
        <FormattedMessage id="library.title.runtimeMinutes" defaultMessage="{minutes} min" values={{ minutes }} />
    ) : (
        <FormattedMessage
            id="library.title.runtimeHours"
            defaultMessage="{hours} hr {minutes} min"
            values={{ hours: Math.floor(minutes / 60), minutes: minutes % 60 }}
        />
    );
}

const Root = styled(Paper)(({ theme }) => ({
    marginBottom: theme.spacing(6),
    overflow: "hidden",
}));

const Banner = styled("img")(({ theme }) => ({
    display: "block",
    width: "100%",
    aspectRatio: "16 / 9",
    objectFit: "cover",
    // Faces are mostly in the upper half
    objectPosition: "50% 30%",
    backgroundColor: theme.palette.grey[900],
    [theme.breakpoints.up("md")]: {
        aspectRatio: "auto",
        height: "clamp(300px, 24vw, 520px)",
    },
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
