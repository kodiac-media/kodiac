import { gql, useQuery } from "@apollo/client";
import {
    Loading,
    LocalErrorScopeApolloContext,
    RouterTab,
    RouterTabs,
    SaveBoundary,
    SaveBoundarySaveButton,
    StackLink,
    StackMainContent,
    StackPageTitle,
    Tooltip,
    useStackApi,
    useStackSwitchApi,
} from "@dextinity/admin";
import { ArrowLeft, ArrowRight, Image } from "@dextinity/admin-icons";
import { IconButton, Link } from "@mui/material";
import { useAdminLanguage } from "@src/common/adminLanguage/AdminLanguageContext";
import { CenteredContent } from "@src/common/CenteredContent";
import { PageHeader } from "@src/common/PageHeader";
import { QueryError } from "@src/common/QueryError";
import { type ReactElement, useEffect, useState } from "react";
import { defineMessages, FormattedDate, FormattedMessage, useIntl } from "react-intl";
import { useLocation } from "react-router-dom";

import { Fact } from "../Facts";
import { EpisodeActionsMenu } from "./EpisodeActionsMenu";
import { EpisodeForm, episodeFormFragment } from "./EpisodeForm";
import type { GQLEpisodePageQuery, GQLEpisodePageQueryVariables } from "./EpisodePage.generated";
import { EpisodeStillDialog, episodeStillFragment } from "./EpisodeStillDialog";
import { formatEpisodeCode } from "./formatEpisodeCode";
import { getEpisodeName, getNumberedEpisodeName } from "./getEpisodeName";
import { mediaFileFragment, MediaFiles } from "./MediaFiles";
import { BannerButton, MediaHead } from "./MediaHead";
import { Runtime } from "./Runtime";

const DETAILS_PATH = "/details";
/** Includes the path that `SaveBoundary` adds */
const DETAILS_SUB_URL = `save${DETAILS_PATH}`;

const episodePageQuery = gql`
    query EpisodePage($id: ID!, $language: Language!) {
        episode(id: $id) {
            id
            number
            airDate
            runtimeMinutes
            episodesInFile {
                id
                number
                name(language: $language)
            }
            ...EpisodeStillImages
            ...EpisodeForm
            files {
                ...MediaFileDetails
            }
            season {
                id
                number
                posterUrl(width: 320)
                episodes {
                    id
                }
            }
        }
    }
    ${episodeStillFragment}
    ${episodeFormFragment}
    ${mediaFileFragment}
`;

const messages = defineMessages({
    title: { id: "library.episodePage.title", defaultMessage: "Episode" },
    previous: { id: "library.episodePage.previous", defaultMessage: "Previous episode" },
    next: { id: "library.episodePage.next", defaultMessage: "Next episode" },
});

export function EpisodePage({ id }: { id: string }) {
    const intl = useIntl();
    const { language } = useAdminLanguage();
    const { data, error, refetch } = useQuery<GQLEpisodePageQuery, GQLEpisodePageQueryVariables>(episodePageQuery, {
        variables: { id, language },
        context: LocalErrorScopeApolloContext,
        fetchPolicy: "cache-and-network",
    });
    const isDetailsTab = useLocation().pathname.endsWith(DETAILS_PATH);

    const stackApi = useStackApi();
    const [isChangingStill, setIsChangingStill] = useState(false);

    // The list of episodes is often scrolled down when an episode is opened
    useEffect(() => {
        window.scrollTo(0, 0);
    }, []);

    const episode = data?.episode;
    if (!episode) {
        const title = intl.formatMessage(messages.title);
        return (
            <StackPageTitle title={title}>
                <PageHeader title={title} />
                <StackMainContent>
                    <CenteredContent>{error ? <QueryError error={error} onRetry={() => refetch()} /> : <Loading />}</CenteredContent>
                </StackMainContent>
            </StackPageTitle>
        );
    }

    const { number, name, overview, airDate, runtimeMinutes, season, files, episodesInFile } = episode;
    // Has to be a string, because `StackPageTitle` updates endlessly with a new element in each render
    const fullName = `${formatEpisodeCode(season.number, number)} ${getEpisodeName(intl, { name, number })}`;
    const episodeIds = season.episodes.map((episode) => episode.id);
    const index = episodeIds.indexOf(id);
    const otherEpisodesInFile = episodesInFile.filter((episode) => episode.id !== id);

    return (
        <StackPageTitle title={fullName}>
            <SaveBoundary>
                <PageHeader
                    title={fullName}
                    actions={
                        <>
                            <EpisodeLink
                                label={intl.formatMessage(messages.previous)}
                                icon={<ArrowLeft />}
                                id={episodeIds[index - 1]}
                                isDetailsTab={isDetailsTab}
                            />
                            <EpisodeLink
                                label={intl.formatMessage(messages.next)}
                                icon={<ArrowRight />}
                                id={episodeIds[index + 1]}
                                isDetailsTab={isDetailsTab}
                            />
                            <EpisodeActionsMenu
                                hasLabel
                                files={files}
                                onAssigned={() => stackApi?.goBack()}
                                onChangeStill={() => setIsChangingStill(true)}
                            />
                            {isDetailsTab && <SaveBoundarySaveButton />}
                        </>
                    }
                />
                <StackMainContent>
                    <MediaHead
                        bannerUrls={{
                            1200: episode.stillUrl1200,
                            2048: episode.stillUrl2048,
                            2560: episode.stillUrl2560,
                            3840: episode.stillUrl3840,
                        }}
                        bannerAction={
                            <BannerButton variant="textLight" startIcon={<Image />} onClick={() => setIsChangingStill(true)}>
                                <FormattedMessage id="library.episodeActions.changeStill" defaultMessage="Change scene image" />
                            </BannerButton>
                        }
                        posterUrl={season.posterUrl}
                        facts={
                            <>
                                {runtimeMinutes && (
                                    <Fact label={<FormattedMessage id="library.title.runtime" defaultMessage="Running time" />}>
                                        <Runtime minutes={runtimeMinutes} />
                                    </Fact>
                                )}
                                {airDate && (
                                    <Fact label={<FormattedMessage id="library.episode.airDate" defaultMessage="First aired" />}>
                                        <FormattedDate value={airDate} dateStyle="medium" timeZone="UTC" />
                                    </Fact>
                                )}
                                <Fact label={<FormattedMessage id="library.title.files" defaultMessage="Files" />}>{files.length}</Fact>
                                {otherEpisodesInFile.length > 0 && (
                                    <Fact label={<FormattedMessage id="library.episode.inSameFile" defaultMessage="In the same file" />}>
                                        {otherEpisodesInFile.map((episode) => (
                                            <div key={episode.id}>
                                                <Link component={StackLink} pageName="episode" payload={episode.id}>
                                                    {getNumberedEpisodeName(intl, [episode])}
                                                </Link>
                                            </div>
                                        ))}
                                    </Fact>
                                )}
                            </>
                        }
                        overview={overview}
                    />
                    <RouterTabs>
                        <RouterTab path="" label={<FormattedMessage id="library.title.files" defaultMessage="Files" />}>
                            <MediaFiles files={files} />
                        </RouterTab>
                        <RouterTab
                            forceRender
                            path={DETAILS_PATH}
                            label={<FormattedMessage id="library.titlePage.details" defaultMessage="Details" />}
                        >
                            <EpisodeForm episode={episode} onReload={refetch} />
                        </RouterTab>
                    </RouterTabs>
                </StackMainContent>
                {isChangingStill && <EpisodeStillDialog episode={{ id, name: fullName }} onClose={() => setIsChangingStill(false)} />}
            </SaveBoundary>
        </StackPageTitle>
    );
}

interface EpisodeLinkProps {
    label: string;
    icon: ReactElement;
    id: string | undefined;
    isDetailsTab: boolean;
}

/** Opens the same tab of the other episode */
function EpisodeLink({ label, icon, id, isDetailsTab }: EpisodeLinkProps) {
    const { activatePage } = useStackSwitchApi();

    return (
        <Tooltip title={label}>
            {/* Disabled buttons don't trigger the tooltip */}
            <span>
                <IconButton
                    aria-label={label}
                    disabled={!id}
                    onClick={() => id && activatePage("episode", id, isDetailsTab ? DETAILS_SUB_URL : undefined)}
                >
                    {icon}
                </IconButton>
            </span>
        </Tooltip>
    );
}
