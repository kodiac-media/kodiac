import { Alert, SelectField } from "@dextinity/admin";
import {
    BlockCategory,
    BlocksFinalForm,
    createCompositeBlock,
    createCompositeBlockField,
    createCompositeBlockSwitchField,
    createCompositeBlockTextField,
} from "@dextinity/cms-admin";
import type { TitleRowBlockData } from "@src/blocks.generated";
import { createTranslatableEnum } from "@src/common/enums/createTranslatableEnum";
import { defineMessage, FormattedMessage } from "react-intl";

import { createTitleSelectionBlock } from "./TitleSelectionBlock";

type Content = TitleRowBlockData["content"];

const MAX_TITLES = 30;

const { Component: TitleRowContent, options: contentOptions } = createTranslatableEnum<Content>({
    titles: defineMessage({ id: "titleRowBlock.content.titles", defaultMessage: "Titles of the library" }),
    continueWatching: defineMessage({ id: "titleRowBlock.content.continueWatching", defaultMessage: "Continue watching" }),
    watchlist: defineMessage({ id: "titleRowBlock.content.watchlist", defaultMessage: "My list" }),
    recommendation: defineMessage({ id: "titleRowBlock.content.recommendation", defaultMessage: "Similar to the last watched title" }),
    upcomingEpisodes: defineMessage({ id: "titleRowBlock.content.upcomingEpisodes", defaultMessage: "New episodes soon" }),
});

const TitleSelectionBlock = createTitleSelectionBlock({ maxCount: MAX_TITLES, defaultCount: 20, defaultSource: "newest" });

const showsTitles = (state: unknown) => (state as TitleRowBlockData).content === "titles";

const automaticHeading = <FormattedMessage id="titleRowBlock.heading.helperText" defaultMessage="Without a text, the heading fits the content" />;

export const TitleRowBlock = createCompositeBlock(
    {
        name: "TitleRow",
        displayName: <FormattedMessage id="titleRowBlock.displayName" defaultMessage="Title row" />,
        category: BlockCategory.Media,
        tags: [
            defineMessage({ id: "titleRowBlock.tag.titles", defaultMessage: "Titles" }),
            defineMessage({ id: "titleRowBlock.tag.list", defaultMessage: "List" }),
        ],
        groups: {
            titles: {
                title: <FormattedMessage id="titleRowBlock.titles" defaultMessage="Titles" />,
                paper: true,
                blocks: {
                    content: {
                        block: createCompositeBlockField<Content>({
                            defaultValue: "titles",
                            AdminComponent: ({ state, updateState }) => (
                                <BlocksFinalForm<{ value: Content }> initialValues={{ value: state }} onSubmit={({ value }) => updateState(value)}>
                                    <SelectField
                                        name="value"
                                        required
                                        fullWidth
                                        variant="horizontal"
                                        label={<FormattedMessage id="titleRowBlock.content" defaultMessage="Content" />}
                                        options={contentOptions}
                                    />
                                    {state !== "titles" && (
                                        <Alert severity="info">
                                            <FormattedMessage
                                                id="titleRowBlock.hiddenIfEmpty"
                                                defaultMessage="The site hides the row while there is nothing to show."
                                            />
                                        </Alert>
                                    )}
                                </BlocksFinalForm>
                            ),
                        }),
                    },
                    selection: { block: TitleSelectionBlock, hiddenForState: (state) => !showsTitles(state) },
                    showRanks: {
                        block: createCompositeBlockSwitchField({
                            defaultValue: false,
                            variant: "horizontal",
                            fieldLabel: <FormattedMessage id="titleRowBlock.ranks" defaultMessage="Ranks" />,
                            label: <FormattedMessage id="titleRowBlock.showRanks" defaultMessage="Show large numbers" />,
                        }),
                        hiddenForState: (state) => !showsTitles(state),
                    },
                },
            },
            heading: {
                title: <FormattedMessage id="titleRowBlock.heading" defaultMessage="Heading" />,
                paper: true,
                blocks: {
                    headingDe: {
                        block: createCompositeBlockTextField({
                            variant: "horizontal",
                            label: <FormattedMessage id="titleRowBlock.headingDe" defaultMessage="German" />,
                            helperText: automaticHeading,
                        }),
                    },
                    headingEn: {
                        block: createCompositeBlockTextField({
                            variant: "horizontal",
                            label: <FormattedMessage id="titleRowBlock.headingEn" defaultMessage="English" />,
                            helperText: automaticHeading,
                        }),
                    },
                },
            },
        },
    },
    (block) => ({
        ...block,
        previewContent: ({ content, selection, headingDe, headingEn }, context) => [
            ...(headingDe || headingEn ? [{ type: "text" as const, content: headingDe || headingEn }] : []),
            ...(content === "titles"
                ? TitleSelectionBlock.previewContent(selection, context)
                : [{ type: "text" as const, content: <TitleRowContent value={content} /> }]),
        ],
    }),
);
