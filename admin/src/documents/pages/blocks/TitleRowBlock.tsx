import { Alert, SelectField, SwitchField, TextField } from "@dextinity/admin";
import { BlockCategory, BlocksFinalForm, createCompositeBlock, createCompositeBlockField } from "@dextinity/cms-admin";
import type { TitleRowBlockData } from "@src/blocks.generated";
import { useAdminLanguage } from "@src/common/adminLanguage/AdminLanguageContext";
import { BlockSection } from "@src/common/blocks/BlockSection";
import { spacingOptions } from "@src/common/blocks/SpaceBlock";
import { createTranslatableEnum } from "@src/common/enums/createTranslatableEnum";
import { LanguageTabs } from "@src/common/LanguageTabs";
import type { GQLLanguage } from "@src/graphql.generated";
import { getLanguageConfig } from "@src/lang";
import { useMemo, useState } from "react";
import { createIntl, defineMessage, FormattedMessage } from "react-intl";

import { getAutomaticHeading } from "./getAutomaticHeading";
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

const headingKeys = { de: "headingDe", en: "headingEn" } as const satisfies Record<GQLLanguage, string>;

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
                    <HeadingSection state={state} onChange={(heading) => updateState((current) => ({ ...current, ...heading }))} />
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

interface HeadingSectionProps {
    state: TitleRowBlockData;
    onChange: (heading: Pick<TitleRowBlockData, "headingDe" | "headingEn">) => void;
}

function HeadingSection({ state, onChange }: HeadingSectionProps) {
    const { language: adminLanguage } = useAdminLanguage();
    const [language, setLanguage] = useState<GQLLanguage>(adminLanguage);
    // The heading is in the language of the tab, not in the one of the admin
    const intl = useMemo(() => createIntl({ locale: language, messages: getLanguageConfig(language).messages }), [language]);

    return (
        <BlockSection title={<FormattedMessage id="titleRowBlock.heading" defaultMessage="Heading" />}>
            <LanguageTabs value={language} onChange={setLanguage} />
            <BlocksFinalForm<{ heading?: string }>
                key={language}
                initialValues={{ heading: state[headingKeys[language]] }}
                onSubmit={({ heading }) => onChange({ [headingKeys[language]]: heading })}
            >
                <TextField
                    name="heading"
                    fullWidth
                    variant="horizontal"
                    label={<FormattedMessage id="titleRowBlock.heading.text" defaultMessage="Text" />}
                    placeholder={getAutomaticHeading(intl, state)}
                    helperText={<FormattedMessage id="titleRowBlock.heading.helperText" defaultMessage="Leave empty to use the automatic heading" />}
                />
            </BlocksFinalForm>
        </BlockSection>
    );
}
