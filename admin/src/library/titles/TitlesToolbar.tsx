import { gql, useQuery } from "@apollo/client";
import { Button, FillSpace, LocalErrorScopeApolloContext, Tooltip } from "@dextinity/admin";
import { Filter, Grid, List, Reset } from "@dextinity/admin-icons";
import {
    Checkbox,
    FormControl,
    FormControlLabel,
    FormLabel,
    ListItemText,
    MenuItem,
    Popover,
    Select,
    Stack,
    ToggleButton,
    ToggleButtonGroup,
} from "@mui/material";
import { styled } from "@mui/material/styles";
import { messageDescriptorMapToValueOptions } from "@src/common/enums/messageDescriptorMapToValueOptions";
import { SearchField } from "@src/common/SearchField";
import type { GQLLibraryType } from "@src/graphql.generated";
import { type ReactNode, useId, useState } from "react";
import { defineMessages, FormattedMessage, useIntl } from "react-intl";

import { genreMessageDescriptorMap } from "../enums/Genre";
import { matchSourceMessageDescriptorMap } from "../enums/MatchSource";
import { metadataStatusMessageDescriptorMap } from "../enums/MetadataStatus";
import { titleTypeMessageDescriptorMap } from "../enums/TitleType";
import { videoQualityMessageDescriptorMap } from "../enums/VideoQuality";
import type { GQLTitleGenresQuery, GQLTitleGenresQueryVariables } from "./TitlesToolbar.generated";
import { emptyTitlesFilter, type TitlesFilter, type TitlesListState } from "./useTitlesListState";

export type TitlesView = "table" | "catalog";

const ALL = "all";

const titleGenresQuery = gql`
    query TitleGenres($libraryId: ID!) {
        titleGenres(libraryId: $libraryId)
    }
`;

const messages = defineMessages({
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
            <SearchField sx={{ width: 220 }} value={state.search} onChange={(search) => onChange({ search })} />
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
                <ViewButton value="catalog" label={intl.formatMessage(messages.catalog)} icon={<Grid />} />
                <ViewButton value="table" label={intl.formatMessage(messages.table)} icon={<List />} />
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

interface FilterButtonProps {
    libraryId: string;
    libraryType: GQLLibraryType;
    filter: TitlesFilter;
    onChange: (filter: TitlesFilter) => void;
}

function FilterButton({ libraryId, libraryType, filter, onChange }: FilterButtonProps) {
    const intl = useIntl();
    const [anchorEl, setAnchorEl] = useState<HTMLElement | null>(null);
    const { data } = useQuery<GQLTitleGenresQuery, GQLTitleGenresQueryVariables>(titleGenresQuery, {
        variables: { libraryId },
        fetchPolicy: "cache-and-network",
        context: LocalErrorScopeApolloContext,
        skip: !anchorEl,
    });
    const count = Object.values(filter).flat().length;
    // A chosen genre can be missing after a title was changed
    const genres = new Set([...(data?.titleGenres ?? []), ...filter.genre]);
    const genreOptions = messageDescriptorMapToValueOptions(genreMessageDescriptorMap, intl)
        .filter(({ value }) => genres.has(value))
        .sort((a, b) => a.label.localeCompare(b.label, intl.locale));

    const renderSelect = (name: keyof TitlesFilter, label: ReactNode, options: { value: string; label: string }[]) => (
        <FilterSelect label={label} values={filter[name]} options={options} onChange={(values) => onChange({ ...filter, [name]: values })} />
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
                    {(libraryType === "anime" || libraryType === "mixed") &&
                        renderSelect(
                            "type",
                            <FormattedMessage id="library.title.type" defaultMessage="Type" />,
                            messageDescriptorMapToValueOptions(titleTypeMessageDescriptorMap, intl),
                        )}
                    {renderSelect("genre", <FormattedMessage id="library.title.genre" defaultMessage="Genre" />, genreOptions)}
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
                    {renderSelect(
                        "matchSource",
                        <FormattedMessage id="library.title.matchSource" defaultMessage="Recognized by" />,
                        // Only anime are searched in AniDB
                        messageDescriptorMapToValueOptions(matchSourceMessageDescriptorMap, intl).filter(
                            ({ value }) => value !== "anidb" || libraryType === "anime",
                        ),
                    )}
                    {libraryType !== "movies" && (
                        <FormControlLabel
                            control={
                                <Checkbox
                                    checked={filter.episodes.length > 0}
                                    onChange={(_, checked) => onChange({ ...filter, episodes: checked ? ["missing"] : [] })}
                                />
                            }
                            label={<FormattedMessage id="library.titlesToolbar.missingEpisodes" defaultMessage="Only with missing episodes" />}
                        />
                    )}
                    <FormControlLabel
                        control={
                            <Checkbox
                                checked={filter.files.length > 0}
                                onChange={(_, checked) => onChange({ ...filter, files: checked ? ["problem"] : [] })}
                            />
                        }
                        label={<FormattedMessage id="library.titlesToolbar.fileProblems" defaultMessage="Only with files that don't fit" />}
                    />
                    <Button variant="textDark" startIcon={<Reset />} disabled={count === 0} onClick={() => onChange(emptyTitlesFilter)}>
                        <FormattedMessage id="library.titlesToolbar.resetFilter" defaultMessage="Reset filter" />
                    </Button>
                </Stack>
            </Popover>
        </>
    );
}

interface FilterSelectProps {
    label: ReactNode;
    values: string[];
    options: { value: string; label: string }[];
    onChange: (values: string[]) => void;
}

function FilterSelect({ label, values, options, onChange }: FilterSelectProps) {
    const labelId = useId();
    const allLabel = <FormattedMessage id="library.titlesToolbar.all" defaultMessage="All" />;

    return (
        <FormControl fullWidth>
            <FormLabel id={labelId}>{label}</FormLabel>
            <Select
                multiple
                labelId={labelId}
                value={values.length > 0 ? values : [ALL]}
                onChange={({ target }) => {
                    const selected = [target.value].flat();
                    // The last clicked option comes last
                    onChange(selected.at(-1) === ALL ? [] : selected.filter((value) => value !== ALL));
                }}
                renderValue={() =>
                    values.length > 0 ? values.map((value) => options.find((option) => option.value === value)?.label ?? value).join(", ") : allLabel
                }
            >
                <MenuItem value={ALL}>
                    <Checkbox checked={values.length === 0} />
                    <ListItemText>{allLabel}</ListItemText>
                </MenuItem>
                {options.map((option) => (
                    <MenuItem key={option.value} value={option.value}>
                        <Checkbox checked={values.includes(option.value)} />
                        <ListItemText>{option.label}</ListItemText>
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
