import { gql, useQuery } from "@apollo/client";
import { Loading, LocalErrorScopeApolloContext, PrettyBytes, StackMainContent, StackPage, StackPageTitle, StackSwitch } from "@dextinity/admin";
import { Image } from "@dextinity/admin-icons";
import { Paper, Typography } from "@mui/material";
import { useAdminLanguage } from "@src/common/adminLanguage/AdminLanguageContext";
import { CenteredContent } from "@src/common/CenteredContent";
import { PageHeader } from "@src/common/PageHeader";
import { QueryError } from "@src/common/QueryError";
import { useEffect, useState } from "react";
import { defineMessages, FormattedMessage, useIntl } from "react-intl";

import { Fact } from "../Facts";
import { EpisodePage } from "./EpisodePage";
import { episodeTileFragment, EpisodeTiles } from "./EpisodeTiles";
import { getSeasonName } from "./getSeasonName";
import { BannerButton, MediaHead } from "./MediaHead";
import { EpisodeCount } from "./MissingEpisodes";
import { Runtime } from "./Runtime";
import { SeasonActionsMenu } from "./SeasonActionsMenu";
import type { GQLSeasonPageQuery, GQLSeasonPageQueryVariables } from "./SeasonPage.generated";
import { SeasonPosterDialog, seasonPosterFragment } from "./SeasonPosterDialog";
import { getSeasonSize, getTotalRuntime } from "./seasonSummary";
import { titleBackdropFragment } from "./TitleHead";

const seasonPageQuery = gql`
    query SeasonPage($id: ID!, $language: Language!) {
        season(id: $id) {
            id
            number
            ...SeasonPosterImages
            episodeCount
            missingEpisodeCount
            year
            episodes(includeMissing: true, isOnePerFile: true) {
                ...EpisodeTile
            }
            title {
                id
                name(language: $language)
                ...TitleBackdrop
            }
        }
    }
    ${seasonPosterFragment}
    ${episodeTileFragment}
    ${titleBackdropFragment}
`;

const messages = defineMessages({
    title: { id: "library.seasonPage.title", defaultMessage: "Season" },
});

export function SeasonPage({ id }: { id: string }) {
    const intl = useIntl();
    const { language } = useAdminLanguage();
    const { data, error, refetch } = useQuery<GQLSeasonPageQuery, GQLSeasonPageQueryVariables>(seasonPageQuery, {
        variables: { id, language },
        context: LocalErrorScopeApolloContext,
        fetchPolicy: "cache-and-network",
    });

    // The list of seasons is often scrolled down when a season is opened
    useEffect(() => {
        window.scrollTo(0, 0);
    }, []);

    const season = data?.season;
    const name = season ? getSeasonName(intl, season.number) : intl.formatMessage(messages.title);

    // `StackSwitch` is also rendered while loading, see `LibraryPage`
    return (
        <StackPageTitle title={name}>
            <StackSwitch>
                <StackPage name="overview">
                    {season ? (
                        <SeasonOverview season={season} name={name} />
                    ) : (
                        <>
                            <PageHeader title={name} />
                            <StackMainContent>
                                <CenteredContent>{error ? <QueryError error={error} onRetry={() => refetch()} /> : <Loading />}</CenteredContent>
                            </StackMainContent>
                        </>
                    )}
                </StackPage>
                {/* The key resets the form when the user goes to the next episode */}
                <StackPage name="episode">{(episodeId) => <EpisodePage key={episodeId} id={episodeId} />}</StackPage>
            </StackSwitch>
        </StackPageTitle>
    );
}

function SeasonOverview({ season, name }: { season: GQLSeasonPageQuery["season"]; name: string }) {
    const { id, number, posterUrl, episodeCount, missingEpisodeCount, year, episodes, title } = season;
    const runtime = getTotalRuntime(episodes);
    const [isChangingPoster, setIsChangingPoster] = useState(false);

    return (
        <>
            <PageHeader title={name} actions={<SeasonActionsMenu hasLabel onChangePoster={() => setIsChangingPoster(true)} />} />
            <StackMainContent>
                <MediaHead
                    bannerUrls={{ 1200: title.backdropUrl, 2048: title.backdropUrl2048, 2560: title.backdropUrl2560, 3840: title.backdropUrl3840 }}
                    bannerAction={
                        <BannerButton variant="textLight" startIcon={<Image />} onClick={() => setIsChangingPoster(true)}>
                            <FormattedMessage id="library.seasonActions.changePoster" defaultMessage="Change poster" />
                        </BannerButton>
                    }
                    posterUrl={posterUrl}
                    facts={
                        <>
                            <Fact label={<FormattedMessage id="library.title.episodes" defaultMessage="Episodes" />}>
                                <EpisodeCount episodeCount={episodeCount} missingEpisodeCount={missingEpisodeCount} />
                            </Fact>
                            {year && <Fact label={<FormattedMessage id="library.season.year" defaultMessage="Year" />}>{year}</Fact>}
                            {runtime > 0 && (
                                <Fact label={<FormattedMessage id="library.title.totalRuntime" defaultMessage="Total running time" />}>
                                    <Runtime minutes={runtime} />
                                </Fact>
                            )}
                            {episodeCount > 0 && (
                                <Fact label={<FormattedMessage id="library.season.size" defaultMessage="Size" />}>
                                    <PrettyBytes value={getSeasonSize(episodes)} />
                                </Fact>
                            )}
                        </>
                    }
                />
                <Paper variant="outlined">
                    <Typography variant="h5" sx={{ padding: 4, paddingBottom: 0 }}>
                        <FormattedMessage id="library.title.episodes" defaultMessage="Episodes" />
                    </Typography>
                    <EpisodeTiles seasonNumber={number} episodes={episodes} />
                </Paper>
            </StackMainContent>
            {isChangingPoster && <SeasonPosterDialog season={{ id, name: `${title.name}, ${name}` }} onClose={() => setIsChangingPoster(false)} />}
        </>
    );
}
