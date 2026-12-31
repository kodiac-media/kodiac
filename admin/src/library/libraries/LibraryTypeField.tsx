import { SelectField } from "@dextinity/admin";
import type { GQLLibraryType } from "@src/graphql.generated";
import type { ReactNode } from "react";
import { useField } from "react-final-form";
import { FormattedMessage } from "react-intl";

import { libraryTypeOptions } from "../enums/LibraryType";

// The other types explain themselves
const typeHints: Partial<Record<GQLLibraryType, ReactNode>> = {
    anime: <FormattedMessage id="library.type.hint.anime" defaultMessage="Movies and series" />,
    mixed: <FormattedMessage id="library.type.hint.mixed" defaultMessage="Movies and series. Files without a clear episode number become movies." />,
};

export function LibraryTypeField() {
    const { input } = useField<GQLLibraryType | undefined>("type", { subscription: { value: true } });

    return (
        <SelectField
            required
            fullWidth
            variant="horizontal"
            name="type"
            label={<FormattedMessage id="library.type" defaultMessage="Type" />}
            options={libraryTypeOptions}
            helperText={input.value && typeHints[input.value]}
        />
    );
}
