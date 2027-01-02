import { TextField } from "@dextinity/admin";
import { BlocksFinalForm } from "@dextinity/cms-admin";
import { useAdminLanguage } from "@src/common/adminLanguage/AdminLanguageContext";
import { BlockSection } from "@src/common/blocks/BlockSection";
import { LanguageTabs } from "@src/common/LanguageTabs";
import type { GQLLanguage } from "@src/graphql.generated";
import { getLanguageConfig } from "@src/lang";
import { type ReactNode, useMemo, useState } from "react";
import { createIntl, FormattedMessage, type IntlShape } from "react-intl";

const headingKeys = { de: "headingDe", en: "headingEn" } as const satisfies Record<GQLLanguage, string>;

interface Headings {
    headingDe?: string;
    headingEn?: string;
}

interface HeadingSectionProps {
    state: Headings;
    onChange: (heading: Headings) => void;
    /** Gets the language of the tab, not the one of the admin */
    getPlaceholder?: (intl: IntlShape) => string;
    helperText: ReactNode;
}

/** Heading of a block with titles, in every language */
export function HeadingSection({ state, onChange, getPlaceholder, helperText }: HeadingSectionProps) {
    const { language: adminLanguage } = useAdminLanguage();
    const [language, setLanguage] = useState<GQLLanguage>(adminLanguage);
    const intl = useMemo(() => createIntl({ locale: language, messages: getLanguageConfig(language).messages }), [language]);

    return (
        <BlockSection title={<FormattedMessage id="headingSection.title" defaultMessage="Heading" />}>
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
                    label={<FormattedMessage id="headingSection.text" defaultMessage="Text" />}
                    placeholder={getPlaceholder?.(intl)}
                    helperText={helperText}
                />
            </BlocksFinalForm>
        </BlockSection>
    );
}
