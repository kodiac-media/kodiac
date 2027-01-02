import { Tab, Tabs } from "@mui/material";
import type { GQLLanguage } from "@src/graphql.generated";
import { contentLanguages } from "@src/library/contentLanguages";
import { FormattedMessage } from "react-intl";

const languageLabels = {
    de: <FormattedMessage id="library.language.de" defaultMessage="German" />,
    en: <FormattedMessage id="library.language.en" defaultMessage="English" />,
};

interface LanguageTabsProps {
    value: GQLLanguage;
    onChange: (language: GQLLanguage) => void;
}

/** Above the fields that have a text for every language, so that only those of one language are visible. */
export function LanguageTabs({ value, onChange }: LanguageTabsProps) {
    return (
        <Tabs value={value} onChange={(_, language) => onChange(language)} sx={{ marginBottom: 5 }}>
            {contentLanguages.map((language) => (
                <Tab key={language} value={language} label={languageLabels[language]} />
            ))}
        </Tabs>
    );
}
