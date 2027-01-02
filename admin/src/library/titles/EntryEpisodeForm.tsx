import { gql, useQuery } from "@apollo/client";
import { Button, FieldContainer, Loading, LocalErrorScopeApolloContext } from "@dextinity/admin";
import { Stack, Typography } from "@mui/material";
import { useAdminLanguage } from "@src/common/adminLanguage/AdminLanguageContext";
import { MonospaceText } from "@src/common/MonospaceText";
import { QueryError } from "@src/common/QueryError";
import { useState } from "react";
import { FormattedMessage, useIntl } from "react-intl";

import { NumbersAutocomplete } from "../NumbersAutocomplete";
import type { GQLEntryEpisodesQuery, GQLEntryEpisodesQueryVariables } from "./EntryEpisodeForm.generated";
import { getEpisodeName } from "./getEpisodeName";
import { getSeasonName } from "./getSeasonName";

const entryEpisodesQuery = gql`
    query EntryEpisodes($titleId: ID!, $metadataId: ID!, $language: Language!) {
        entryEpisodes(titleId: $titleId, metadataId: $metadataId, language: $language) {
            episodes {
                season
                number
                name
            }
            suggestion {
                season
                number
            }
        }
    }
`;

interface EntryEpisodeFormProps {
    titleId: string;
    path: string;
    entry: { id: string; name: string };
    isSaving: boolean;
    onBack: () => void;
    onAssign: (place: { season: number; episodes: number[] }) => void;
}

/** A file that was not recognized as an episode needs its season and episode. */
export function EntryEpisodeForm({ titleId, entry, ...props }: EntryEpisodeFormProps) {
    const { language } = useAdminLanguage();
    const { data, error, refetch } = useQuery<GQLEntryEpisodesQuery, GQLEntryEpisodesQueryVariables>(entryEpisodesQuery, {
        variables: { titleId, metadataId: entry.id, language },
        context: LocalErrorScopeApolloContext,
    });
    if (error) {
        return <QueryError error={error} onRetry={() => refetch()} />;
    }
    return data ? <EpisodeFields {...props} entry={entry} {...data.entryEpisodes} /> : <Loading behavior="fillParent" />;
}

type EpisodeFieldsProps = Omit<EntryEpisodeFormProps, "titleId"> & GQLEntryEpisodesQuery["entryEpisodes"];

function EpisodeFields({ path, entry, isSaving, onBack, onAssign, episodes, suggestion }: EpisodeFieldsProps) {
    const intl = useIntl();
    const [season, setSeason] = useState<number | null>(suggestion?.season ?? null);
    const [numbers, setNumbers] = useState<number[]>(suggestion ? [suggestion.number] : []);
    const episodesOfSeason = episodes.filter((episode) => episode.season === season);

    return (
        <Stack spacing={4}>
            <Typography>
                {suggestion ? (
                    <FormattedMessage
                        id="library.entryEpisodeForm.suggestion"
                        defaultMessage="The file becomes an episode of “{name}”. The name of the suggested episode is in the file name."
                        values={{ name: entry.name }}
                    />
                ) : (
                    <FormattedMessage
                        id="library.entryEpisodeForm.description"
                        defaultMessage="The file becomes an episode of “{name}”."
                        values={{ name: entry.name }}
                    />
                )}
            </Typography>
            <MonospaceText sx={{ overflowWrap: "anywhere" }}>{path}</MonospaceText>
            <div>
                <FieldContainer
                    variant="horizontal"
                    fullWidth
                    required
                    label={<FormattedMessage id="library.assignFileDialog.season" defaultMessage="Season" />}
                >
                    <NumbersAutocomplete
                        label={intl.formatMessage({ id: "library.assignFileDialog.season", defaultMessage: "Season" })}
                        options={[...new Set(episodes.map((episode) => episode.season))]}
                        getLabel={(number) => getSeasonName(intl, number)}
                        value={season === null ? [] : [season]}
                        onChange={([number = null]) => {
                            setSeason(number);
                            setNumbers([]);
                        }}
                    />
                </FieldContainer>
                <FieldContainer
                    variant="horizontal"
                    fullWidth
                    required
                    disabled={season === null}
                    label={<FormattedMessage id="library.assignFileDialog.episodes" defaultMessage="Episode" />}
                >
                    <NumbersAutocomplete
                        multiple
                        disabled={season === null}
                        label={intl.formatMessage({ id: "library.assignFileDialog.episodes", defaultMessage: "Episode" })}
                        options={episodesOfSeason.map(({ number }) => number)}
                        getLabel={(number) => {
                            const name = episodesOfSeason.find((episode) => episode.number === number)?.name ?? null;
                            return name ? `${number}. ${name}` : getEpisodeName(intl, { name, number });
                        }}
                        value={numbers}
                        onChange={setNumbers}
                    />
                </FieldContainer>
            </div>
            <Stack direction="row" spacing={2} sx={{ justifyContent: "flex-end" }}>
                <Button variant="textDark" disabled={isSaving} onClick={onBack}>
                    <FormattedMessage id="library.entryEpisodeForm.back" defaultMessage="Back to search" />
                </Button>
                <Button
                    loading={isSaving}
                    disabled={season === null || numbers.length === 0}
                    onClick={() => season !== null && onAssign({ season, episodes: numbers })}
                >
                    <FormattedMessage id="library.titleMatch.assign" defaultMessage="Assign" />
                </Button>
            </Stack>
        </Stack>
    );
}
