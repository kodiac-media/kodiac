import { gql } from "@apollo/client";
import { Image } from "@dextinity/admin-icons";
import { FormattedMessage } from "react-intl";

import { MatchSource } from "../enums/MatchSource";
import { Fact } from "../Facts";
import { useGenreNames } from "../useGenreNames";
import { BannerButton, MediaHead } from "./MediaHead";
import { EpisodeCount } from "./MissingEpisodes";
import { Runtime } from "./Runtime";
import { SeriesFileFacts, seriesFileFactsFragment } from "./SeriesFileFacts";
import type { GQLTitleHeadFragment } from "./TitleHead.generated";

export const titleBackdropFragment = gql`
    fragment TitleBackdrop on Title {
        backdropUrl(width: 1200)
        backdropUrl2048: backdropUrl(width: 2048)
        backdropUrl2560: backdropUrl(width: 2560)
        backdropUrl3840: backdropUrl(width: 3840)
    }
`;

export const titleHeadFragment = gql`
    fragment TitleHead on Title {
        type
        originalName
        matchSource
        episodeOrderName
        overview(language: $language)
        runtimeMinutes
        posterUrl(width: 320)
        ...TitleBackdrop
        genres
        episodeCount
        missingEpisodeCount
        files {
            id
        }
        ...SeriesFileFacts
    }
    ${titleBackdropFragment}
    ${seriesFileFactsFragment}
`;

interface TitleHeadProps {
    title: GQLTitleHeadFragment;
    onChangeImages: () => void;
}

export function TitleHead({ title, onChangeImages }: TitleHeadProps) {
    const {
        type,
        originalName,
        matchSource,
        episodeOrderName,
        overview,
        runtimeMinutes,
        posterUrl,
        backdropUrl,
        genres,
        episodeCount,
        missingEpisodeCount,
        files,
    } = title;
    const isMovie = type === "movie";
    const genreNames = useGenreNames(genres);

    return (
        <MediaHead
            bannerUrls={{ 1200: backdropUrl, 2048: title.backdropUrl2048, 2560: title.backdropUrl2560, 3840: title.backdropUrl3840 }}
            bannerAction={
                <BannerButton variant="textLight" startIcon={<Image />} onClick={onChangeImages}>
                    <FormattedMessage id="library.titleActions.changeImages" defaultMessage="Change images" />
                </BannerButton>
            }
            posterUrl={posterUrl}
            facts={
                <>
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
                    {genreNames.length > 0 && (
                        <Fact label={<FormattedMessage id="library.title.genres" defaultMessage="Genres" />}>{genreNames.join(", ")}</Fact>
                    )}
                    {originalName && (
                        <Fact label={<FormattedMessage id="library.title.originalName" defaultMessage="Original title" />}>{originalName}</Fact>
                    )}
                    {matchSource && (
                        <Fact label={<FormattedMessage id="library.title.matchSource" defaultMessage="Recognized by" />}>
                            <MatchSource value={matchSource} />
                        </Fact>
                    )}
                    {episodeOrderName && (
                        <Fact label={<FormattedMessage id="library.title.episodeOrder" defaultMessage="Order of the episodes" />}>
                            {episodeOrderName}
                        </Fact>
                    )}
                    {isMovie ? (
                        <Fact label={<FormattedMessage id="library.title.files" defaultMessage="Files" />}>{files.length}</Fact>
                    ) : (
                        <>
                            <Fact label={<FormattedMessage id="library.title.episodes" defaultMessage="Episodes" />}>
                                <EpisodeCount episodeCount={episodeCount} missingEpisodeCount={missingEpisodeCount} />
                            </Fact>
                            <SeriesFileFacts title={title} />
                        </>
                    )}
                </>
            }
            overview={overview}
        />
    );
}
