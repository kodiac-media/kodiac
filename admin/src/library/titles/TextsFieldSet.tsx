import { FieldSet, TextAreaField, TextField } from "@dextinity/admin";
import { useAdminLanguage } from "@src/common/adminLanguage/AdminLanguageContext";
import { InfoTooltip } from "@src/common/InfoTooltip";
import { LanguageTabs } from "@src/common/LanguageTabs";
import type { GQLLanguage, GQLTranslatedField, GQLTranslationInput } from "@src/graphql.generated";
import { Fragment, useState } from "react";
import { FormattedMessage } from "react-intl";

import { contentLanguages } from "../contentLanguages";
import { ChangedManually } from "./ChangedManually";

interface Translation {
    language: GQLLanguage;
    name: string | null;
    overview: string | null;
    lockedFields: GQLTranslatedField[];
}

export type TextsFormValues = Record<GQLLanguage, { name?: string; overview?: string }>;

export function getTextsFormValues(translations: Translation[]): TextsFormValues {
    const getValues = (language: GQLLanguage) => {
        const translation = translations.find((translation) => translation.language === language);
        return { name: translation?.name ?? undefined, overview: translation?.overview ?? undefined };
    };
    return { de: getValues("de"), en: getValues("en") };
}

export function getTranslationsInput(values: TextsFormValues): GQLTranslationInput[] {
    return contentLanguages.map((language) => ({
        language,
        name: values[language]?.name ?? null,
        overview: values[language]?.overview ?? null,
    }));
}

/** Title and description of a movie, a series or an episode in all languages */
export function TextsFieldSet({ translations }: { translations: Translation[] }) {
    const { language: adminLanguage } = useAdminLanguage();
    const [language, setLanguage] = useState<GQLLanguage>(adminLanguage);
    const lockedFields = translations.find((translation) => translation.language === language)?.lockedFields ?? [];

    return (
        <FieldSet
            title={
                <>
                    <FormattedMessage id="library.titleForm.texts" defaultMessage="Texts" />
                    <InfoTooltip>
                        <FormattedMessage
                            id="library.titleForm.texts.info"
                            defaultMessage="Title and description come from TMDB. Changed texts are kept when the metadata is reloaded. After saving, a cleared field gets the text from TMDB again."
                        />
                    </InfoTooltip>
                </>
            }
            initiallyExpanded
        >
            <LanguageTabs value={language} onChange={setLanguage} />
            <Fragment key={language}>
                <TextField
                    fullWidth
                    variant="horizontal"
                    name={`${language}.name`}
                    label={<FormattedMessage id="library.title.name" defaultMessage="Title" />}
                    helperText={lockedFields.includes("name") && <ChangedManually />}
                />
                <TextAreaField
                    fullWidth
                    variant="horizontal"
                    name={`${language}.overview`}
                    // Grows with the text
                    rows={undefined}
                    minRows={5}
                    label={<FormattedMessage id="library.title.overview" defaultMessage="Description" />}
                    helperText={lockedFields.includes("overview") && <ChangedManually />}
                />
            </Fragment>
        </FieldSet>
    );
}
