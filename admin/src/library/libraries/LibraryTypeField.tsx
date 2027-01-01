import { SelectField } from "@dextinity/admin";
import { ListItemText, MenuItem } from "@mui/material";
import type { GQLLibraryType } from "@src/graphql.generated";
import type { ReactNode } from "react";
import { FormattedMessage } from "react-intl";

import { LibraryType, libraryTypeOptions } from "../enums/LibraryType";

const typeDescriptions: Record<GQLLibraryType, ReactNode> = {
    movies: <FormattedMessage id="library.type.description.movies" defaultMessage="Every file is a movie." />,
    series: <FormattedMessage id="library.type.description.series" defaultMessage="Every file is an episode." />,
    anime: (
        <FormattedMessage
            id="library.type.description.anime"
            defaultMessage="Series and movies, also with episodes numbered across all seasons, such as “One Piece - 1071”."
        />
    ),
    mixed: (
        <FormattedMessage
            id="library.type.description.mixed"
            defaultMessage="For folders with movies and series. Separate libraries recognize episodes more reliably."
        />
    ),
};

export function LibraryTypeField() {
    return (
        <SelectField<GQLLibraryType>
            required
            fullWidth
            variant="horizontal"
            name="type"
            label={<FormattedMessage id="library.type" defaultMessage="Type" />}
            componentsProps={{ finalFormSelect: { renderValue: (value) => <LibraryType value={value as GQLLibraryType} /> } }}
        >
            {libraryTypeOptions.map(({ value, label }) => (
                <MenuItem key={value} value={value} sx={{ whiteSpace: "normal" }}>
                    <ListItemText primary={label} secondary={typeDescriptions[value]} />
                </MenuItem>
            ))}
        </SelectField>
    );
}
