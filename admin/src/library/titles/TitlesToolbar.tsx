import { gql, useQuery } from "@apollo/client";
import { Button, FillSpace, LocalErrorScopeApolloContext, Tooltip } from "@dextinity/admin";
import { Filter, Grid, List, Reset, Search } from "@dextinity/admin-icons";
import { FormControl, FormLabel, InputAdornment, InputBase, MenuItem, Popover, Select, Stack, ToggleButton, ToggleButtonGroup } from "@mui/material";
import { styled } from "@mui/material/styles";
import { useAdminLanguage } from "@src/common/adminLanguage/AdminLanguageContext";
import { messageDescriptorMapToValueOptions } from "@src/common/enums/messageDescriptorMapToValueOptions";
import type { GQLLibraryType } from "@src/graphql.generated";
import { type ReactNode, useEffect, useId, useRef, useState } from "react";
import { defineMessages, FormattedMessage, useIntl } from "react-intl";

import { metadataStatusMessageDescriptorMap } from "../enums/MetadataStatusChip";
import { titleTypeMessageDescriptorMap } from "../enums/TitleType";
import { videoQualityMessageDescriptorMap } from "../enums/VideoQuality";
import type { GQLTitleGenresQuery, GQLTitleGenresQueryVariables } from "./TitlesToolbar.generated";
import type { TitlesFilter, TitlesListState } from "./useTitlesListState";

export type TitlesView = "table" | "catalog";

const SEARCH_DELAY_MS = 300;
const ALL = "all";

const titleGenresQuery = gql`
    query TitleGenres($libraryId: ID!, $language: Language!) {
        titleGenres(libraryId: $libraryId, language: $language)
    }
`;

const messages = defineMessages({
    search: { id: "library.titlesToolbar.search", defaultMessage: "Search" },
    sort: { id: "library.titlesToolbar.sort", defaultMessage: "Sort by" },
    view: { id: "library.titlesToolbar.view", defaultMessage: "View" },
    table: { id: "library.titlesToolbar.table", defaultMessage: "Table" },
    catalog: { id: "library.titlesToolbar.catalog", defaultMessage: "Catalog" },
});

const sortMessages = defineMessages({
    "createdAt:desc": { id: "library.titlesToolbar.sort.lastAdded", defaultMessage: "Last added" },
    "createdAt:asc": { id: "library.titlesToolbar.sort.firstAdded", defaultMessage: "First added" },
    "sortName:asc": { id: "library.titlesToolbar.sort.nameAsc", defaultMessage: "Title A–Z" },
    "sortName:desc": { id: "library.titlesToolbar.sort.nameDesc", defaultMessage: "Title Z–A" },
    "year:desc": { id: "library.titlesToolbar.sort.newest", defaultMessage: "Newest" },
    "year:asc": { id: "library.titlesToolbar.sort.oldest", defaultMessage: "Oldest" },
    "size:desc": { id: "library.titlesToolbar.sort.largest", defaultMessage: "Largest" },
    "size:asc": { id: "library.titlesToolbar.sort.smallest", defaultMessage: "Smallest" },
});

interface TitlesToolbarProps {
    libraryId: string;
    libraryType: GQLLibraryType;
    state: TitlesListState;
    onChange: (change: Partial<TitlesListState>) => void;
    view: TitlesView;
    onViewChange: (view: TitlesView) => void;
}

export function TitlesToolbar({ libraryId, libraryType, state, onChange, view, onViewChange }: TitlesToolbarProps) {
    const intl = useIntl();

    return (
        <Root>
            <SearchField value={state.search} onChange={(search) => onChange({ search })} />
            <FilterButton libraryId={libraryId} libraryType={libraryType} filter={state.filter} onChange={(filter) => onChange({ filter })} />
            <FillSpace />
            {/* The table is sorted with its column headers */}
            {view === "catalog" && (
                <Select
                    value={`${state.sort.field}:${state.sort.direction}`}
                    onChange={({ target }) => {
                        const [field, direction] = target.value.split(":") as [TitlesListState["sort"]["field"], "asc" | "desc"];
                        onChange({ sort: { field, direction } });
                    }}
                    inputProps={{ "aria-label": intl.formatMessage(messages.sort) }}
                >
                    {Object.entries(sortMessages).map(([value, message]) => (
                        <MenuItem key={value} value={value}>
                            {intl.formatMessage(message)}
                        </MenuItem>
                    ))}
                </Select>
            )}
            <ToggleButtonGroup
                exclusive
                value={view}
                onChange={(_, value: TitlesView | null) => value && onViewChange(value)}
                aria-label={intl.formatMessage(messages.view)}
            >
                <ViewButton value="table" label={intl.formatMessage(messages.table)} icon={<List />} />
                <ViewButton value="catalog" label={intl.formatMessage(messages.catalog)} icon={<Grid />} />
            </ToggleButtonGroup>
        </Root>
    );
}

interface ViewButtonProps {
    value: TitlesView;
    label: string;
    icon: ReactNode;
}

// The group passes further props such as `selected` to its children
function ViewButton({ label, icon, ...props }: ViewButtonProps) {
    return (
        <Tooltip title={label}>
            <ToggleButton {...props} aria-label={label}>
                {icon}
            </ToggleButton>
        </Tooltip>
    );
}

function SearchField({ value, onChange }: { value: string; onChange: (value: string) => void }) {
    const label = useIntl().formatMessage(messages.search);
    const [input, setInput] = useState(value);
    const timeout = useRef<ReturnType<typeof setTimeout>>(undefined);

    // The list can reset the search
    useEffect(() => setInput(value), [value]);
    useEffect(() => () => clearTimeout(timeout.current), []);

    return (
        <InputBase
            value={input}
            onChange={({ target }) => {
                setInput(target.value);
                clearTimeout(timeout.current);
                timeout.current = setTimeout(() => onChange(target.value), SEARCH_DELAY_MS);
            }}
            placeholder={label}
            startAdornment={
                <InputAdornment position="start">
                    <Search />
                </InputAdornment>
            }
            inputProps={{ "aria-label": label, type: "search" }}
        />
    );
}

interface FilterButtonProps {
    libraryId: string;
    libraryType: GQLLibraryType;
    filter: TitlesFilter;
    onChange: (filter: TitlesFilter) => void;
}

function FilterButton({ libraryId, libraryType, filter, onChange }: FilterButtonProps) {
    const intl = useIntl();
    const { language } = useAdminLanguage();
    const [anchorEl, setAnchorEl] = useState<HTMLElement | null>(null);
    const { data } = useQuery<GQLTitleGenresQuery, GQLTitleGenresQueryVariables>(titleGenresQuery, {
        variables: { libraryId, language },
        fetchPolicy: "cache-and-network",
        context: LocalErrorScopeApolloContext,
        skip: !anchorEl,
    });
    const count = Object.values(filter).filter(Boolean).length;
    // The chosen genre can be missing after the user changed the language
    const genres = [...new Set([...(data?.titleGenres ?? []), ...(filter.genre ? [filter.genre] : [])])];

    const renderSelect = (name: keyof TitlesFilter, label: ReactNode, options: { value: string; label: string }[]) => (
        <FilterSelect label={label} value={filter[name]} options={options} onChange={(value) => onChange({ ...filter, [name]: value })} />
    );

    return (
        <>
            <Button variant="outlined" startIcon={<Filter />} aria-haspopup="dialog" onClick={({ currentTarget }) => setAnchorEl(currentTarget)}>
                <FormattedMessage id="library.titlesToolbar.filter" defaultMessage="Filter{count, plural, =0 {} other { (#)}}" values={{ count }} />
            </Button>
            <Popover
                open={anchorEl !== null}
                anchorEl={anchorEl}
                onClose={() => setAnchorEl(null)}
                anchorOrigin={{ vertical: "bottom", horizontal: "left" }}
            >
                <Stack spacing={4} sx={{ width: 280, padding: 4 }}>
                    {libraryType === "anime" &&
                        renderSelect(
                            "type",
                            <FormattedMessage id="library.title.type" defaultMessage="Type" />,
                            messageDescriptorMapToValueOptions(titleTypeMessageDescriptorMap, intl),
                        )}
                    {renderSelect(
                        "genre",
                        <FormattedMessage id="library.title.genre" defaultMessage="Genre" />,
                        genres.map((genre) => ({ value: genre, label: genre })),
                    )}
                    {renderSelect(
                        "quality",
                        <FormattedMessage id="library.title.quality" defaultMessage="Quality" />,
                        messageDescriptorMapToValueOptions(videoQualityMessageDescriptorMap, intl),
                    )}
                    {renderSelect(
                        "metadataStatus",
                        <FormattedMessage id="library.title.metadata" defaultMessage="Metadata" />,
                        messageDescriptorMapToValueOptions(metadataStatusMessageDescriptorMap, intl),
                    )}
                    <Button variant="textDark" startIcon={<Reset />} disabled={count === 0} onClick={() => onChange({})}>
                        <FormattedMessage id="library.titlesToolbar.resetFilter" defaultMessage="Reset filter" />
                    </Button>
                </Stack>
            </Popover>
        </>
    );
}

interface FilterSelectProps {
    label: ReactNode;
    value: string | undefined;
    options: { value: string; label: string }[];
    onChange: (value: string | undefined) => void;
}

function FilterSelect({ label, value, options, onChange }: FilterSelectProps) {
    const labelId = useId();

    return (
        <FormControl fullWidth>
            <FormLabel id={labelId}>{label}</FormLabel>
            <Select labelId={labelId} value={value ?? ALL} onChange={({ target }) => onChange(target.value === ALL ? undefined : target.value)}>
                <MenuItem value={ALL}>
                    <FormattedMessage id="library.titlesToolbar.all" defaultMessage="All" />
                </MenuItem>
                {options.map((option) => (
                    <MenuItem key={option.value} value={option.value}>
                        {option.label}
                    </MenuItem>
                ))}
            </Select>
        </FormControl>
    );
}

const Root = styled("div")(({ theme }) => ({
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    gap: theme.spacing(2),
    padding: theme.spacing(2),
    borderBottom: `1px solid ${theme.palette.divider}`,
}));
