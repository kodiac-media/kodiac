import { gql, useQuery } from "@apollo/client";
import { Alert, LocalErrorScopeApolloContext, SelectField } from "@dextinity/admin";
import { type BlockInterface, BlocksFinalForm, createBlockSkeleton } from "@dextinity/cms-admin";
import type { TitleSelectionBlockData } from "@src/blocks.generated";
import { createTranslatableEnum } from "@src/common/enums/createTranslatableEnum";
import { SliderField } from "@src/common/SliderField";
import { genreMessageDescriptorMap } from "@src/library/enums/Genre";
import { defineMessage, defineMessages, FormattedMessage, useIntl } from "react-intl";

import { ChosenTitlesField } from "./ChosenTitlesField";
import type {
    GQLTitleSelectionLibrariesQuery,
    GQLTitleSelectionRatingQuery,
    GQLTitleSelectionRatingQueryVariables,
} from "./TitleSelectionBlock.generated";

const { Component: TitleSelectionSource, options: sourceOptions } = createTranslatableEnum<TitleSelectionBlockData["source"]>({
    random: defineMessage({ id: "titleSelectionBlock.source.random", defaultMessage: "Random" }),
    newest: defineMessage({ id: "titleSelectionBlock.source.newest", defaultMessage: "Recently added" }),
    bestRated: defineMessage({ id: "titleSelectionBlock.source.bestRated", defaultMessage: "Top rated" }),
    manual: defineMessage({ id: "titleSelectionBlock.source.manual", defaultMessage: "Chosen titles" }),
});

const { options: randomChangeOptions } = createTranslatableEnum<NonNullable<TitleSelectionBlockData["randomChange"]>>({
    daily: defineMessage({ id: "titleSelectionBlock.randomChange.daily", defaultMessage: "Every day, the same for everyone" }),
    everyVisit: defineMessage({ id: "titleSelectionBlock.randomChange.everyVisit", defaultMessage: "On every visit" }),
});

export const titleKindMessages = defineMessages({
    movies: { id: "titleSelectionBlock.kind.movies", defaultMessage: "Movies" },
    series: { id: "titleSelectionBlock.kind.series", defaultMessage: "Series" },
    anime: { id: "titleSelectionBlock.kind.anime", defaultMessage: "Anime" },
});
const { Component: TitleKind, options: kindOptions } = createTranslatableEnum<NonNullable<TitleSelectionBlockData["kind"]>>(titleKindMessages);

// Selects cannot have an empty value
const ALL = "all";

interface TitleSelectionOptions {
    maxCount: number;
    defaultCount: number;
    defaultSource: TitleSelectionBlockData["source"];
}

/** Decides which titles a block shows. */
export const createTitleSelectionBlock = ({
    maxCount,
    defaultCount,
    defaultSource,
}: TitleSelectionOptions): BlockInterface<TitleSelectionBlockData, TitleSelectionBlockData, TitleSelectionBlockData> => ({
    ...createBlockSkeleton(),
    name: "TitleSelection",
    displayName: <FormattedMessage id="titleSelectionBlock.displayName" defaultMessage="Title selection" />,
    defaultValues: () => ({ source: defaultSource, titleIds: [], count: defaultCount, randomChange: "daily" }),
    extractTextContents: () => [],
    previewContent: ({ source, titleIds, kind, genre, count }) => [
        {
            type: "text",
            content: (
                <>
                    <TitleSelectionSource value={source} />
                    {" · "}
                    {source !== "manual" && kind && (
                        <>
                            <TitleKind value={kind} />
                            {" · "}
                        </>
                    )}
                    {source !== "manual" && genre && (
                        <>
                            <FormattedMessage {...genreMessageDescriptorMap[genre]} />
                            {" · "}
                        </>
                    )}
                    <FormattedMessage
                        id="titleSelectionBlock.count.preview"
                        defaultMessage="{count, plural, one {# title} other {# titles}}"
                        values={{ count: source === "manual" ? titleIds.length : count }}
                    />
                </>
            ),
        },
    ],
    AdminComponent: ({ state, updateState }) => (
        <BlocksFinalForm<TitleSelectionBlockData>
            initialValues={{
                ...state,
                randomChange: state.randomChange ?? "daily",
                kind: state.kind ?? (ALL as TitleSelectionBlockData["kind"]),
                libraryId: state.libraryId ?? ALL,
                genre: state.genre ?? (ALL as TitleSelectionBlockData["genre"]),
            }}
            onSubmit={({ kind, libraryId, genre, ...values }) =>
                updateState({
                    ...values,
                    kind: (kind as string) === ALL ? undefined : kind,
                    libraryId: libraryId === ALL ? undefined : libraryId,
                    genre: (genre as string) === ALL ? undefined : genre,
                })
            }
        >
            <SelectField
                name="source"
                required
                fullWidth
                variant="horizontal"
                label={<FormattedMessage id="titleSelectionBlock.source" defaultMessage="Selection" />}
                options={sourceOptions}
            />
            {state.source === "bestRated" && <MissingRatingsAlert libraryId={state.libraryId} />}
            {state.source === "random" && (
                <SelectField
                    name="randomChange"
                    required
                    fullWidth
                    variant="horizontal"
                    label={<FormattedMessage id="titleSelectionBlock.randomChange" defaultMessage="New titles" />}
                    options={randomChangeOptions}
                />
            )}
            {state.source === "manual" ? <ChosenTitlesField name="titleIds" /> : <AutomaticSelectionFields state={state} maxCount={maxCount} />}
        </BlocksFinalForm>
    ),
});

/** Without ratings, the order of the titles has no meaning. */
function MissingRatingsAlert({ libraryId }: { libraryId?: string }) {
    const { data } = useQuery<GQLTitleSelectionRatingQuery, GQLTitleSelectionRatingQueryVariables>(
        gql`
            query TitleSelectionRating($filter: TitleFilter) {
                titles(filter: $filter, sort: [{ field: rating, direction: DESC }], limit: 1) {
                    nodes {
                        id
                        mainRating {
                            value
                        }
                    }
                }
            }
        `,
        { variables: { filter: libraryId ? { library: { equal: libraryId } } : undefined }, context: LocalErrorScopeApolloContext },
    );
    const bestTitle = data?.titles.nodes[0];

    return bestTitle && !bestTitle.mainRating ? (
        <Alert severity="warning" sx={{ marginBottom: 4 }}>
            <FormattedMessage
                id="titleSelectionBlock.missingRatings"
                defaultMessage="No title has a rating yet. The next scan of the library loads the ratings."
            />
        </Alert>
    ) : null;
}

function AutomaticSelectionFields({ state: { libraryId }, maxCount }: { state: TitleSelectionBlockData; maxCount: number }) {
    const intl = useIntl();
    const { data, loading } = useQuery<GQLTitleSelectionLibrariesQuery>(
        gql`
            query TitleSelectionLibraries {
                libraries {
                    id
                    name
                }
            }
        `,
        { context: LocalErrorScopeApolloContext },
    );
    const libraries = data?.libraries ?? [];
    const isLibraryMissing = libraryId !== undefined && !libraries.some(({ id }) => id === libraryId);
    const genreOptions = Object.entries(genreMessageDescriptorMap)
        .map(([value, message]) => ({ value, label: intl.formatMessage(message) }))
        .sort((a, b) => a.label.localeCompare(b.label, intl.locale));

    return (
        <>
            <SelectField
                name="kind"
                required
                fullWidth
                variant="horizontal"
                label={<FormattedMessage id="titleSelectionBlock.kind" defaultMessage="Type" />}
                options={[{ value: ALL, label: <FormattedMessage id="titleSelectionBlock.allKinds" defaultMessage="All types" /> }, ...kindOptions]}
            />
            <SelectField
                name="libraryId"
                required
                fullWidth
                variant="horizontal"
                label={<FormattedMessage id="titleSelectionBlock.library" defaultMessage="Library" />}
                options={[
                    { value: ALL, label: <FormattedMessage id="titleSelectionBlock.allLibraries" defaultMessage="All libraries" /> },
                    ...libraries.map(({ id, name }) => ({ value: id, label: name })),
                    ...(isLibraryMissing
                        ? [
                              {
                                  value: libraryId,
                                  label: loading ? (
                                      ""
                                  ) : data ? (
                                      <FormattedMessage id="titleSelectionBlock.deletedLibrary" defaultMessage="Deleted library" />
                                  ) : (
                                      <FormattedMessage id="titleSelectionBlock.unknownLibrary" defaultMessage="Library could not be loaded" />
                                  ),
                              },
                          ]
                        : []),
                ]}
            />
            <SelectField
                name="genre"
                required
                fullWidth
                variant="horizontal"
                label={<FormattedMessage id="titleSelectionBlock.genre" defaultMessage="Genre" />}
                options={[
                    { value: ALL, label: <FormattedMessage id="titleSelectionBlock.allGenres" defaultMessage="All genres" /> },
                    ...genreOptions,
                ]}
            />
            <SliderField
                name="count"
                fullWidth
                variant="horizontal"
                label={<FormattedMessage id="titleSelectionBlock.count" defaultMessage="Number of titles" />}
                min={1}
                max={maxCount}
            />
        </>
    );
}
