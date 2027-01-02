import { FieldContainer } from "@dextinity/admin";
import { MenuItem, Select } from "@mui/material";
import { useAdminLanguage } from "@src/common/adminLanguage/AdminLanguageContext";
import type { GQLLanguage } from "@src/graphql.generated";
import { Fragment, type ReactNode, useState } from "react";
import { FormattedMessage, useIntl } from "react-intl";

import { contentLanguages } from "../contentLanguages";
import { getLanguageName } from "../streamLanguages";

interface ImageLanguageSelectionProps {
    /** Shows the images of the selected language */
    children: (language: GQLLanguage) => ReactNode;
}

/** For images that contain the name of the title, so that each language has its own. */
export function ImageLanguageSelection({ children }: ImageLanguageSelectionProps) {
    const intl = useIntl();
    const { language: adminLanguage } = useAdminLanguage();
    const [language, setLanguage] = useState<GQLLanguage>(adminLanguage);
    const options = contentLanguages
        .map((value) => ({ value, name: getLanguageName(value, adminLanguage) }))
        .sort((a, b) => a.name.localeCompare(b.name, adminLanguage));

    return (
        <>
            <FieldContainer label={<FormattedMessage id="library.titleImages.language" defaultMessage="Language on the site" />}>
                <Select
                    value={language}
                    onChange={({ target }) => setLanguage(target.value)}
                    inputProps={{ "aria-label": intl.formatMessage({ id: "library.titleImages.language", defaultMessage: "Language on the site" }) }}
                    sx={{ minWidth: 220 }}
                >
                    {options.map(({ value, name }) => (
                        <MenuItem key={value} value={value}>
                            {name}
                        </MenuItem>
                    ))}
                </Select>
            </FieldContainer>
            <Fragment key={language}>{children(language)}</Fragment>
        </>
    );
}
