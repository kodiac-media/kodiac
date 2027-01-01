import { gql, useMutation, useQuery } from "@apollo/client";
import { CheckboxField, FieldContainer, FieldSet, FinalForm, LocalErrorScopeApolloContext, Tooltip } from "@dextinity/admin";
import { Reload } from "@dextinity/admin-icons";
import { IconButton, Skeleton, Typography } from "@mui/material";
import { styled } from "@mui/material/styles";
import { ApiErrorReason } from "@src/common/feedback/apiError";
import { InfoTooltip } from "@src/common/InfoTooltip";
import { RelativeTime } from "@src/common/RelativeTime";
import { TaskStatusChip } from "@src/tasks/enums/TaskStatusChip";
import { useStartTask } from "@src/tasks/useStartTask";
import { type ReactNode, useMemo } from "react";
import { FormattedDate, FormattedMessage, useIntl } from "react-intl";

import type {
    GQLAnimeListStatusQuery,
    GQLAnimeListStatusQueryVariables,
    GQLAnimeSettingsFormFragment,
    GQLUpdateAnimeSettingsMutation,
    GQLUpdateAnimeSettingsMutationVariables,
} from "./AnimeSettingsForm.generated";

const POLL_INTERVAL_MS = 2000;

export const animeSettingsFragment = gql`
    fragment AnimeSettingsForm on AnimeSettings {
        isAnimeListUsed
    }
`;

const updateAnimeSettingsMutation = gql`
    mutation UpdateAnimeSettings($input: AnimeSettingsInput!) {
        updateAnimeSettings(input: $input) {
            isAnimeListUsed
        }
    }
`;

const animeListStatusQuery = gql`
    query AnimeListStatus {
        animeSettings {
            isAnimeListUsed
            animeNameCount
            animeListLoadedAt
            nextAnimeListUpdateAt
        }
        task(name: updateAnimeList) {
            name
            status
        }
    }
`;

type FormValues = Pick<GQLAnimeSettingsFormFragment, "isAnimeListUsed">;

interface AnimeSettingsFormProps {
    settings: GQLAnimeSettingsFormFragment;
}

/** The mutation loads the queries of `SettingsPage` and `AnimeListStatus` again. */
export function AnimeSettingsForm({ settings: { isAnimeListUsed } }: AnimeSettingsFormProps) {
    const [updateSettings] = useMutation<GQLUpdateAnimeSettingsMutation, GQLUpdateAnimeSettingsMutationVariables>(updateAnimeSettingsMutation, {
        refetchQueries: ["SettingsPage", "AnimeListStatus"],
        awaitRefetchQueries: true,
    });
    const initialValues = useMemo<FormValues>(() => ({ isAnimeListUsed }), [isAnimeListUsed]);

    return (
        <FinalForm<FormValues>
            onSubmit={async ({ isAnimeListUsed }) => {
                await updateSettings({ variables: { input: { isAnimeListUsed } } });
            }}
            mode="edit"
            initialValues={initialValues}
            subscription={{}}
        >
            {() => (
                <FieldSet
                    initiallyExpanded
                    title={
                        <>
                            <FormattedMessage id="settings.anime.title" defaultMessage="Anime" />
                            <InfoTooltip>
                                <FormattedMessage
                                    id="settings.anime.info"
                                    defaultMessage="AniDB knows the names of anime in many languages, so that scans find the right entry on TMDB. Images, seasons and texts still come from TMDB. Changes apply from the next scan."
                                />
                            </InfoTooltip>
                        </>
                    }
                >
                    <CheckboxField
                        name="isAnimeListUsed"
                        variant="horizontal"
                        fullWidth
                        fieldLabel={<FormattedMessage id="settings.anime.recognition" defaultMessage="Recognition" />}
                        label={<FormattedMessage id="settings.anime.isAnimeListUsed" defaultMessage="Recognize anime with AniDB" />}
                    />
                    <FieldContainer
                        variant="horizontal"
                        fullWidth
                        label={<FormattedMessage id="settings.anime.list" defaultMessage="List of AniDB" />}
                    >
                        <AnimeListStatus />
                    </FieldContainer>
                </FieldSet>
            )}
        </FinalForm>
    );
}

function AnimeListStatus() {
    const intl = useIntl();
    const { data, error, refetch } = useQuery<GQLAnimeListStatusQuery, GQLAnimeListStatusQueryVariables>(animeListStatusQuery, {
        context: LocalErrorScopeApolloContext,
        fetchPolicy: "cache-and-network",
        pollInterval: POLL_INTERVAL_MS,
    });
    const { start, loading: isStarting } = useStartTask("updateAnimeList");
    if (!data) {
        return error ? <ApiErrorReason error={error} /> : <Skeleton width={240} />;
    }

    const { isAnimeListUsed, animeNameCount, animeListLoadedAt, nextAnimeListUpdateAt } = data.animeSettings;
    const isRunning = data.task.status === "running";
    const updateLabel = intl.formatMessage({ id: "settings.anime.list.update", defaultMessage: "Update now" });
    return (
        <Row>
            <Typography variant="body2">
                {animeListLoadedAt ? (
                    <FormattedMessage
                        id="settings.anime.list.loaded"
                        defaultMessage="{count, plural, one {# name} other {# names}}, updated {time}"
                        values={{ count: animeNameCount, time: <RelativeTime key="time" value={animeListLoadedAt} /> }}
                    />
                ) : (
                    <FormattedMessage id="settings.anime.list.notLoaded" defaultMessage="Not loaded yet" />
                )}
            </Typography>
            <Tooltip title={getDisabledReason({ isAnimeListUsed, nextAnimeListUpdateAt }) || updateLabel}>
                <span>
                    <IconButton
                        aria-label={updateLabel}
                        loading={isStarting || isRunning}
                        disabled={!isAnimeListUsed || Boolean(nextAnimeListUpdateAt)}
                        onClick={async () => {
                            await start();
                            await refetch();
                        }}
                    >
                        <Reload />
                    </IconButton>
                </span>
            </Tooltip>
            {data.task.status === "failed" && <TaskStatusChip name="updateAnimeList" status="failed" />}
        </Row>
    );
}

function getDisabledReason({
    isAnimeListUsed,
    nextAnimeListUpdateAt,
}: Pick<GQLAnimeListStatusQuery["animeSettings"], "isAnimeListUsed" | "nextAnimeListUpdateAt">): ReactNode {
    if (!isAnimeListUsed) {
        return <FormattedMessage id="settings.anime.list.off" defaultMessage="Recognition with AniDB is turned off." />;
    }
    return (
        nextAnimeListUpdateAt && (
            <FormattedMessage
                id="settings.anime.list.wait"
                defaultMessage="AniDB allows this only once a day, next on {time}."
                values={{ time: <FormattedDate key="time" value={nextAnimeListUpdateAt} dateStyle="medium" timeStyle="short" /> }}
            />
        )
    );
}

const Row = styled("div")(({ theme }) => ({
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    gap: theme.spacing(2),
    // As high as an input, so that the text is in line with the label
    minHeight: 40,
}));
