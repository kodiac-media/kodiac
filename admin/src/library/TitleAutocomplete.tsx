import { gql, useApolloClient, useQuery } from "@apollo/client";
import { LocalErrorScopeApolloContext } from "@dextinity/admin";
import { Autocomplete, InputBase, ListItemText } from "@mui/material";
import { useAdminLanguage } from "@src/common/adminLanguage/AdminLanguageContext";
import { useEffect, useRef, useState } from "react";

import { TitleType } from "./enums/TitleType";
import type { GQLTitleOptionFragment, GQLTitleOptionsQuery, GQLTitleOptionsQueryVariables } from "./TitleAutocomplete.generated";
import { TitlePoster } from "./titles/TitlePoster";

const SEARCH_DELAY_MS = 250;
const PAGE_SIZE = 30;
const LOAD_MORE_DISTANCE_PX = 400;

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
    query TitleOptions(
        $offset: Int!
        $limit: Int!
        $filter: TitleFilter
        $isPlayable: Boolean
        $withoutDuplicates: Boolean!
        $excludedIds: [ID!]
        $search: String
        $language: Language!
    ) {
        titles(
            offset: $offset
            limit: $limit
            filter: $filter
            isPlayable: $isPlayable
            withoutDuplicates: $withoutDuplicates
            excludedIds: $excludedIds
            search: $search
            language: $language
        ) {
            nodes {
                ...TitleOption
            }
            totalCount
        }
    }
    ${titleOptionFragment}
`;

interface TitleAutocompleteProps {
    /** Without it, the titles of all libraries can be chosen */
    libraryId?: string;
    /** Leaves out titles without a file that can be played */
    isPlayable?: true;
    /** Shows a movie or series only once if several libraries contain it */
    withoutDuplicates?: boolean;
    /** Leaves out these titles, also if another library contains them */
    excludedIds?: string[];
    /** Clears the field after a title is chosen, so that another one can be added */
    clearsOnSelect?: boolean;
    label: string;
    placeholder?: string;
    value: GQLTitleOptionFragment | null;
    onChange: (value: GQLTitleOptionFragment | null) => void;
}

export function TitleAutocomplete({
    libraryId,
    isPlayable,
    withoutDuplicates = false,
    excludedIds,
    clearsOnSelect = false,
    label,
    placeholder,
    value,
    onChange,
}: TitleAutocompleteProps) {
    const { language } = useAdminLanguage();
    const [open, setOpen] = useState(false);
    const [input, setInput] = useState("");
    const [search, setSearch] = useState("");
    useEffect(() => {
        const timeout = setTimeout(() => setSearch(input), SEARCH_DELAY_MS);
        return () => clearTimeout(timeout);
    }, [input]);

    // The name of the chosen title is not a search
    const getSearch = (text: string) => (text !== value?.name && text.trim()) || undefined;
    const variables = {
        limit: PAGE_SIZE,
        withoutDuplicates,
        excludedIds,
        filter: libraryId ? { library: { equal: libraryId } } : undefined,
        isPlayable,
        search: getSearch(search),
        language,
    };
    const { data, loading } = useQuery<GQLTitleOptionsQuery, GQLTitleOptionsQueryVariables>(titleOptionsQuery, {
        variables: { ...variables, offset: 0 },
        context: LocalErrorScopeApolloContext,
        skip: !open,
    });

    const client = useApolloClient();
    const resultsKey = JSON.stringify(variables);
    const currentResultsKey = useRef(resultsKey);
    useEffect(() => {
        currentResultsKey.current = resultsKey;
    }, [resultsKey]);
    const loadingResultsKey = useRef<string>(undefined);
    const [more, setMore] = useState<{ resultsKey: string; titles: GQLTitleOptionFragment[] }>();

    // Titles of the previous search would look like results of the new one
    const isSearchPending = getSearch(input) !== variables.search;
    const titles = data && !isSearchPending ? [...data.titles.nodes, ...(more?.resultsKey === resultsKey ? more.titles : [])] : [];

    const loadMore = async () => {
        if (!data || isSearchPending || loadingResultsKey.current === resultsKey || titles.length >= data.titles.totalCount) {
            return;
        }
        loadingResultsKey.current = resultsKey;
        try {
            const { data: nextData } = await client.query<GQLTitleOptionsQuery, GQLTitleOptionsQueryVariables>({
                query: titleOptionsQuery,
                variables: { ...variables, offset: titles.length },
                context: LocalErrorScopeApolloContext,
                fetchPolicy: "network-only",
            });
            // The user can have changed the search in the meantime
            if (currentResultsKey.current === resultsKey) {
                setMore({ resultsKey, titles: [...titles.slice(data.titles.nodes.length), ...nextData.titles.nodes] });
            }
        } catch {
            // Scrolling tries it again
        } finally {
            if (loadingResultsKey.current === resultsKey) {
                loadingResultsKey.current = undefined;
            }
        }
    };

    return (
        <Autocomplete
            fullWidth
            open={open}
            onOpen={() => setOpen(true)}
            onClose={() => setOpen(false)}
            loading={loading || isSearchPending}
            options={titles}
            value={value}
            onChange={(_, nextValue) => onChange(nextValue)}
            inputValue={input}
            onInputChange={(_, nextInput, reason) => setInput(clearsOnSelect && reason === "selectOption" ? "" : nextInput)}
            getOptionLabel={({ name }) => name}
            isOptionEqualToValue={(option, { id }) => option.id === id}
            // The API already filters
            filterOptions={(options) => options}
            slotProps={{
                listbox: {
                    onScroll: ({ currentTarget: { scrollHeight, scrollTop, clientHeight } }) => {
                        if (scrollHeight - scrollTop - clientHeight < LOAD_MORE_DISTANCE_PX) {
                            loadMore();
                        }
                    },
                },
            }}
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
