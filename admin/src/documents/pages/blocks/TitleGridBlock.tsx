import { SelectField } from "@dextinity/admin";
import { BlockCategory, type BlockInterface, BlocksFinalForm, createBlockSkeleton } from "@dextinity/cms-admin";
import type { TitleGridBlockData } from "@src/blocks.generated";
import { BlockSection } from "@src/common/blocks/BlockSection";
import { createTranslatableEnum } from "@src/common/enums/createTranslatableEnum";
import { defineMessage, FormattedMessage } from "react-intl";

import { HeadingSection } from "./HeadingSection";
import { defaultPosterCard, PosterCardSection } from "./PosterCardSection";
import { getTitleFilterFormValues, parseTitleFilterFormValues, TitleFilterFields, TitleFilterSummary } from "./TitleFilterFields";

const { Component: TitleGridSorting, options: sortingOptions } = createTranslatableEnum<TitleGridBlockData["sorting"]>({
    name: defineMessage({ id: "titleGridBlock.sorting.name", defaultMessage: "Name" }),
    newest: defineMessage({ id: "titleGridBlock.sorting.newest", defaultMessage: "Recently added" }),
    bestRated: defineMessage({ id: "titleGridBlock.sorting.bestRated", defaultMessage: "Top rated" }),
    year: defineMessage({ id: "titleGridBlock.sorting.year", defaultMessage: "Year, newest first" }),
});

export const TitleGridBlock: BlockInterface<TitleGridBlockData, TitleGridBlockData, TitleGridBlockData> = {
    ...createBlockSkeleton(),
    name: "TitleGrid",
    displayName: <FormattedMessage id="titleGridBlock.displayName" defaultMessage="Title grid" />,
    category: BlockCategory.Media,
    tags: [
        defineMessage({ id: "titleGridBlock.tag.titles", defaultMessage: "Titles" }),
        defineMessage({ id: "titleGridBlock.tag.catalog", defaultMessage: "Catalog" }),
    ],
    defaultValues: () => ({ sorting: "name", card: defaultPosterCard }),
    extractTextContents: ({ headingDe, headingEn }) => [headingDe, headingEn].filter((heading) => heading !== undefined),
    previewContent: ({ kind, genre, sorting, headingDe, headingEn }) => [
        ...(headingDe || headingEn ? [{ type: "text" as const, content: headingDe || headingEn }] : []),
        {
            type: "text",
            content: (
                <>
                    <TitleFilterSummary kind={kind} genre={genre} />
                    <TitleGridSorting value={sorting} />
                </>
            ),
        },
    ],
    AdminComponent: ({ state, updateState }) => (
        <>
            <BlockSection title={<FormattedMessage id="titleGridBlock.titles" defaultMessage="Titles" />}>
                <BlocksFinalForm<Pick<TitleGridBlockData, "kind" | "libraryId" | "genre" | "sorting">>
                    initialValues={{ ...getTitleFilterFormValues(state), sorting: state.sorting }}
                    onSubmit={({ sorting, ...filter }) => updateState((current) => ({ ...current, ...parseTitleFilterFormValues(filter), sorting }))}
                >
                    <TitleFilterFields libraryId={state.libraryId} />
                    <SelectField
                        name="sorting"
                        required
                        fullWidth
                        variant="horizontal"
                        label={<FormattedMessage id="titleGridBlock.sorting" defaultMessage="Sorting" />}
                        options={sortingOptions}
                    />
                </BlocksFinalForm>
            </BlockSection>
            <HeadingSection
                state={state}
                onChange={(heading) => updateState((current) => ({ ...current, ...heading }))}
                helperText={
                    <FormattedMessage id="titleGridBlock.heading.helperText" defaultMessage="Leave empty to show only the number of titles" />
                }
            />
            <PosterCardSection state={state.card} onChange={(card) => updateState((current) => ({ ...current, card }))} />
        </>
    ),
};
