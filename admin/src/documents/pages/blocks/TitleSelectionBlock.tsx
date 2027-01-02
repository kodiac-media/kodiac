import { gql, useQuery } from "@apollo/client";
import { Alert, LocalErrorScopeApolloContext, SelectField } from "@dextinity/admin";
import { type BlockInterface, BlocksFinalForm, createBlockSkeleton } from "@dextinity/cms-admin";
import type { TitleSelectionBlockData } from "@src/blocks.generated";
import { createTranslatableEnum } from "@src/common/enums/createTranslatableEnum";
import { SliderField } from "@src/common/SliderField";
import { defineMessage, FormattedMessage } from "react-intl";

import { ChosenTitlesField } from "./ChosenTitlesField";
import { getTitleFilterFormValues, parseTitleFilterFormValues, TitleFilterFields, TitleFilterSummary } from "./TitleFilterFields";
import type { GQLTitleSelectionRatingQuery, GQLTitleSelectionRatingQueryVariables } from "./TitleSelectionBlock.generated";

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
                    {source !== "manual" && <TitleFilterSummary kind={kind} genre={genre} />}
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
                ...getTitleFilterFormValues(state),
            }}
            onSubmit={(values) => updateState({ ...values, ...parseTitleFilterFormValues(values) })}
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
            {state.source === "manual" ? (
                <ChosenTitlesField name="titleIds" />
            ) : (
                <>
                    <TitleFilterFields libraryId={state.libraryId} />
                    <SliderField
                        name="count"
                        fullWidth
                        variant="horizontal"
                        label={<FormattedMessage id="titleSelectionBlock.count" defaultMessage="Number of titles" />}
                        min={1}
                        max={maxCount}
                    />
                </>
            )}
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
