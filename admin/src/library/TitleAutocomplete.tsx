import { gql, useQuery } from "@apollo/client";
import { LocalErrorScopeApolloContext } from "@dextinity/admin";
import { Autocomplete, InputBase, ListItemText } from "@mui/material";
import { useAdminLanguage } from "@src/common/adminLanguage/AdminLanguageContext";
import { useEffect, useState } from "react";

import { TitleType } from "./enums/TitleType";
import type { GQLTitleOptionFragment, GQLTitleOptionsQuery, GQLTitleOptionsQueryVariables } from "./TitleAutocomplete.generated";
import { TitlePoster } from "./titles/TitlePoster";

const SEARCH_DELAY_MS = 250;

export const titleOptionFragment = gql`
    fragment TitleOption on Title {
        id
        name(language: $language)
        type
        year
        smallPosterUrl: posterUrl(width: 96)
    }
`;

const titleOptionsQuery = gql`
    query TitleOptions($filter: TitleFilter, $isPlayable: Boolean, $search: String, $language: Language!) {
        titles(limit: 30, filter: $filter, isPlayable: $isPlayable, search: $search, language: $language) {
            nodes {
                ...TitleOption
            }
        }
    }
    ${titleOptionFragment}
`;

interface TitleAutocompleteProps {
    /** Without it, the titles of all libraries can be chosen */
    libraryId?: string;
    /** Leaves out titles without a file that can be played */
    isPlayable?: true;
    /** Clears the field after a title is chosen, so that another one can be added */
    clearsOnSelect?: boolean;
    label: string;
    placeholder?: string;
    value: GQLTitleOptionFragment | null;
    onChange: (value: GQLTitleOptionFragment | null) => void;
}

export function TitleAutocomplete({ libraryId, isPlayable, clearsOnSelect = false, label, placeholder, value, onChange }: TitleAutocompleteProps) {
    const { language } = useAdminLanguage();
    const [open, setOpen] = useState(false);
    const [input, setInput] = useState("");
    const [search, setSearch] = useState("");
    useEffect(() => {
        const timeout = setTimeout(() => setSearch(input), SEARCH_DELAY_MS);
        return () => clearTimeout(timeout);
    }, [input]);

    const { data, previousData, loading } = useQuery<GQLTitleOptionsQuery, GQLTitleOptionsQueryVariables>(titleOptionsQuery, {
        // The name of the chosen title is not a search
        variables: {
            filter: libraryId ? { library: { equal: libraryId } } : undefined,
            isPlayable,
            search: (search !== value?.name && search.trim()) || undefined,
            language,
        },
        context: LocalErrorScopeApolloContext,
        skip: !open,
    });

    return (
        <Autocomplete
            fullWidth
            open={open}
            onOpen={() => setOpen(true)}
            onClose={() => setOpen(false)}
            loading={loading}
            options={(data ?? previousData)?.titles.nodes ?? []}
            value={value}
            onChange={(_, nextValue) => onChange(nextValue)}
            inputValue={input}
            onInputChange={(_, nextInput, reason) => setInput(clearsOnSelect && reason === "selectOption" ? "" : nextInput)}
            getOptionLabel={({ name }) => name}
            isOptionEqualToValue={(option, { id }) => option.id === id}
            // The API already filters
            filterOptions={(options) => options}
            renderOption={({ key: _, ...props }, { id, name, type, year, smallPosterUrl }) => (
                <li key={id} {...props}>
                    <TitlePoster url={smallPosterUrl} width={32} />
                    <ListItemText
                        sx={{ marginLeft: 3 }}
                        primary={name}
                        secondary={
                            <>
                                <TitleType value={type} />
                                {year && ` · ${year}`}
                            </>
                        }
                    />
                </li>
            )}
            renderInput={({ InputProps, inputProps, InputLabelProps: _, ...params }) => (
                <InputBase {...params} {...InputProps} placeholder={placeholder} inputProps={{ ...inputProps, "aria-label": label }} />
            )}
        />
    );
}
