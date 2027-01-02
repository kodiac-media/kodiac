import { Alert, SelectField, SwitchField } from "@dextinity/admin";
import { BlockCategory, BlocksFinalForm, createCompositeBlock, createCompositeBlockField } from "@dextinity/cms-admin";
import type { TitleRowBlockData } from "@src/blocks.generated";
import { BlockSection } from "@src/common/blocks/BlockSection";
import { spacingOptions } from "@src/common/blocks/SpaceBlock";
import { createTranslatableEnum } from "@src/common/enums/createTranslatableEnum";
import { defineMessage, FormattedMessage } from "react-intl";

import { getAutomaticHeading } from "./getAutomaticHeading";
import { HeadingSection } from "./HeadingSection";
import { defaultPosterCard, PosterCardSection } from "./PosterCardSection";
import { createTitleSelectionBlock } from "./TitleSelectionBlock";

const MAX_TITLES = 30;

const { Component: TitleRowContent, options: contentOptions } = createTranslatableEnum<TitleRowBlockData["content"]>({
    titles: defineMessage({ id: "titleRowBlock.content.titles", defaultMessage: "Titles of the library" }),
    continueWatching: defineMessage({ id: "titleRowBlock.content.continueWatching", defaultMessage: "Continue watching" }),
    watchlist: defineMessage({ id: "titleRowBlock.content.watchlist", defaultMessage: "My list" }),
    recommendation: defineMessage({ id: "titleRowBlock.content.recommendation", defaultMessage: "Similar to the last watched title" }),
    upcomingEpisodes: defineMessage({ id: "titleRowBlock.content.upcomingEpisodes", defaultMessage: "New episodes soon" }),
});

const TitleSelectionBlock = createTitleSelectionBlock({ maxCount: MAX_TITLES, defaultCount: 20, defaultSource: "newest" });

// The component of the block shows all fields itself, because the automatic heading depends on the other fields
const createField = <Value,>(defaultValue: Value) => ({ block: createCompositeBlockField<Value>({ defaultValue, AdminComponent: () => null }) });

// Selects cannot have an empty value
const NO_SPACE = "none";

export const TitleRowBlock = createCompositeBlock(
    {
        name: "TitleRow",
        displayName: <FormattedMessage id="titleRowBlock.displayName" defaultMessage="Title row" />,
        category: BlockCategory.Media,
        tags: [
            defineMessage({ id: "titleRowBlock.tag.titles", defaultMessage: "Titles" }),
            defineMessage({ id: "titleRowBlock.tag.list", defaultMessage: "List" }),
        ],
        blocks: {
            content: createField<TitleRowBlockData["content"]>("titles"),
            selection: { block: TitleSelectionBlock },
            showRanks: createField<boolean>(false),
            card: createField<TitleRowBlockData["card"]>(defaultPosterCard),
            headingDe: createField<string | undefined>(undefined),
            headingEn: createField<string | undefined>(undefined),
            spaceBelow: createField<TitleRowBlockData["spaceBelow"]>("d200"),
        },
    },
    (block) => {
        block.previewContent = ({ content, selection, headingDe, headingEn }, context) => [
            ...(headingDe || headingEn ? [{ type: "text" as const, content: headingDe || headingEn }] : []),
            ...(content === "titles"
                ? TitleSelectionBlock.previewContent(selection, context)
                : [{ type: "text" as const, content: <TitleRowContent value={content} /> }]),
        ];
        block.AdminComponent = function TitleRowAdminComponent({ state, updateState }) {
            return (
                <>
                    <BlockSection title={<FormattedMessage id="titleRowBlock.titles" defaultMessage="Titles" />}>
                        <BlocksFinalForm<Pick<TitleRowBlockData, "content">>
                            initialValues={{ content: state.content }}
                            onSubmit={({ content }) => updateState((current) => ({ ...current, content }))}
                        >
                            <SelectField
                                name="content"
                                required
                                fullWidth
                                variant="horizontal"
                                label={<FormattedMessage id="titleRowBlock.content" defaultMessage="Content" />}
                                options={contentOptions}
                            />
                        </BlocksFinalForm>
                        {state.content === "titles" ? (
                            <>
                                <TitleSelectionBlock.AdminComponent
                                    state={state.selection}
                                    updateState={(selection) =>
                                        updateState((current) => ({
                                            ...current,
                                            selection: typeof selection === "function" ? selection(current.selection) : selection,
                                        }))
                                    }
                                />
                                <BlocksFinalForm<Pick<TitleRowBlockData, "showRanks">>
                                    initialValues={{ showRanks: state.showRanks }}
                                    onSubmit={({ showRanks }) => updateState((current) => ({ ...current, showRanks }))}
                                >
                                    <SwitchField
                                        name="showRanks"
                                        fullWidth
                                        variant="horizontal"
                                        fieldLabel={<FormattedMessage id="titleRowBlock.ranks" defaultMessage="Ranks" />}
                                        label={<FormattedMessage id="titleRowBlock.showRanks" defaultMessage="Show large numbers" />}
                                    />
                                </BlocksFinalForm>
                            </>
                        ) : (
                            <Alert severity="info">
                                <FormattedMessage
                                    id="titleRowBlock.hiddenIfEmpty"
                                    defaultMessage="The site hides the row while there is nothing to show."
                                />
                            </Alert>
                        )}
                    </BlockSection>
                    <HeadingSection
                        state={state}
                        onChange={(heading) => updateState((current) => ({ ...current, ...heading }))}
                        getPlaceholder={(intl) => getAutomaticHeading(intl, state)}
                        helperText={
                            <FormattedMessage id="titleRowBlock.heading.helperText" defaultMessage="Leave empty to use the automatic heading" />
                        }
                    />
                    {(state.content === "titles" || state.content === "watchlist" || state.content === "recommendation") && (
                        <PosterCardSection
                            state={state.card ?? defaultPosterCard}
                            onChange={(card) => updateState((current) => ({ ...current, card }))}
                        />
                    )}
                    <BlockSection title={<FormattedMessage id="titleRowBlock.layout" defaultMessage="Layout" />}>
                        <BlocksFinalForm<{ spaceBelow: string }>
                            initialValues={{ spaceBelow: state.spaceBelow ?? NO_SPACE }}
                            onSubmit={({ spaceBelow }) =>
                                updateState((current) => ({
                                    ...current,
                                    spaceBelow: spaceBelow === NO_SPACE ? undefined : (spaceBelow as TitleRowBlockData["spaceBelow"]),
                                }))
                            }
                        >
                            <SelectField
                                name="spaceBelow"
                                required
                                fullWidth
                                variant="horizontal"
                                label={<FormattedMessage id="titleRowBlock.spaceBelow" defaultMessage="Space below" />}
                                options={[
                                    { value: NO_SPACE, label: <FormattedMessage id="titleRowBlock.spaceBelow.none" defaultMessage="None" /> },
                                    ...spacingOptions,
                                ]}
                            />
                        </BlocksFinalForm>
                    </BlockSection>
                </>
            );
        };
        return block;
    },
);
