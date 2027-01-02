import type { GQLGenre, GQLMatchSource, GQLMetadataStatus, GQLTitleSortField, GQLTitleType, GQLVideoQuality } from "@src/graphql.generated";
import { useHistory, useLocation } from "react-router-dom";

export interface TitlesFilter {
    quality: GQLVideoQuality[];
    genre: GQLGenre[];
    metadataStatus: GQLMetadataStatus[];
    matchSource: GQLMatchSource[];
    type: GQLTitleType[];
    episodes: "missing"[];
    files: "problem"[];
}

export interface TitlesListState {
    search: string;
    filter: TitlesFilter;
    sort: { field: GQLTitleSortField; direction: "asc" | "desc" };
    page: number;
    pageSize: number;
}

const filterNames = ["quality", "genre", "metadataStatus", "matchSource", "type", "episodes", "files"] as const;
export const emptyTitlesFilter: TitlesFilter = { quality: [], genre: [], metadataStatus: [], matchSource: [], type: [], episodes: [], files: [] };
const DEFAULT_PAGE_SIZE = 25;

/** The state is in the URL, so that it stays when the user switches the view or comes back from a title. */
export function useTitlesListState(): [TitlesListState, (change: Partial<TitlesListState>) => void] {
    const history = useHistory();
    const params = new URLSearchParams(useLocation().search);
    const [field, direction] = (params.get("sort") ?? "sortName:asc").split(":");

    const state: TitlesListState = {
        search: params.get("search") ?? "",
        filter: Object.fromEntries(filterNames.map((name) => [name, params.getAll(name)])) as unknown as TitlesFilter,
        sort: { field: field as GQLTitleSortField, direction: direction === "asc" ? "asc" : "desc" },
        page: Number(params.get("page") ?? 0),
        pageSize: Number(params.get("pageSize") ?? DEFAULT_PAGE_SIZE),
    };

    const change = (values: Partial<TitlesListState>) => {
        // Other results start on the first page
        const { search, filter, sort, page, pageSize } = { ...state, page: 0, ...values };
        // Delayed changes, such as from the search field, have to use the current URL
        const { location } = history;
        const nextParams = new URLSearchParams(location.search);
        nextParams.delete("search");
        if (search) {
            nextParams.set("search", search);
        }
        for (const name of filterNames) {
            nextParams.delete(name);
            filter[name].forEach((value) => nextParams.append(name, value));
        }
        nextParams.set("sort", `${sort.field}:${sort.direction}`);
        nextParams.set("page", String(page));
        nextParams.set("pageSize", String(pageSize));
        history.replace({ ...location, search: nextParams.toString() });
    };

    return [state, change];
}
