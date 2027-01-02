import { TextField } from "@dextinity/admin";
import { BlockCategory, BlocksFinalForm, createCompositeBlock, createCompositeBlockField } from "@dextinity/cms-admin";
import { useAdminLanguage } from "@src/common/adminLanguage/AdminLanguageContext";
import { LanguageTabs } from "@src/common/LanguageTabs";
import type { GQLLanguage } from "@src/graphql.generated";
import { useState } from "react";
import { FormattedMessage } from "react-intl";

import { BlockSection } from "./BlockSection";
import { LinkBlock } from "./LinkBlock";

const textField = createCompositeBlockField<string>({ defaultValue: "", AdminComponent: () => null });
const textKeys = { de: "textDe", en: "textEn" } as const satisfies Record<GQLLanguage, string>;

export const TextLinkBlock = createCompositeBlock(
    {
        name: "TextLink",
        displayName: <FormattedMessage id="textLinkBlock.displayName" defaultMessage="Link" />,
        category: BlockCategory.Navigation,
        blocks: {
            textDe: { block: textField },
            textEn: { block: textField },
            link: { block: LinkBlock },
        },
    },
    (block) => {
        block.previewContent = ({ textDe, textEn }) => [{ type: "text", content: [textDe, textEn].filter(Boolean).join(" / ") }];
        block.AdminComponent = function TextLinkAdminComponent({ state, updateState }) {
            const { language: adminLanguage } = useAdminLanguage();
            const [language, setLanguage] = useState<GQLLanguage>(adminLanguage);
            const textKey = textKeys[language];

            return (
                <>
                    <BlockSection title={<FormattedMessage id="textLinkBlock.text" defaultMessage="Text" />}>
                        <LanguageTabs value={language} onChange={setLanguage} />
                        <BlocksFinalForm<{ text?: string }>
                            key={language}
                            initialValues={{ text: state[textKey] }}
                            onSubmit={({ text = "" }) => updateState((current) => ({ ...current, [textKey]: text }))}
                        >
                            <TextField
                                name="text"
                                fullWidth
                                variant="horizontal"
                                label={<FormattedMessage id="textLinkBlock.label" defaultMessage="Label" />}
                                helperText={
                                    !state[textKey] && (
                                        <FormattedMessage
                                            id="textLinkBlock.textFallback"
                                            defaultMessage="Without a text, the site shows the one in the other language"
                                        />
                                    )
                                }
                            />
                        </BlocksFinalForm>
                    </BlockSection>
                    <BlockSection title={<FormattedMessage id="textLinkBlock.target" defaultMessage="Target" />} disablePadding>
                        <LinkBlock.AdminComponent
                            state={state.link}
                            updateState={(link) =>
                                updateState((current) => ({ ...current, link: typeof link === "function" ? link(current.link) : link }))
                            }
                        />
                    </BlockSection>
                </>
            );
        };
        return block;
    },
);
