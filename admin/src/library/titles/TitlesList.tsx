import { useApolloClient } from "@apollo/client";
import { Button, useStoredState } from "@dextinity/admin";
import { Reset, Video } from "@dextinity/admin-icons";
import { Paper } from "@mui/material";
import { styled } from "@mui/material/styles";
import { EmptyState } from "@src/common/EmptyState";
import { QueryError } from "@src/common/QueryError";
import type { GQLLibraryType } from "@src/graphql.generated";
import { type ReactNode, useCallback, useEffect, useState } from "react";
import { FormattedMessage } from "react-intl";

import { TitleImagesDialog } from "./TitleImagesDialog";
import { TitleMatchDialog } from "./TitleMatchDialog";
import { CATALOG_PAGE_SIZE, TitlesCatalog } from "./TitlesCatalog";
import { TitleCount, TitlesPagination } from "./TitlesPagination";
import { TitlesTable } from "./TitlesTable";
import { TitlesToolbar, type TitlesView } from "./TitlesToolbar";
import { useRefreshTitle } from "./useRefreshTitle";
import { emptyTitlesFilter, type TitlesListState, useTitlesListState } from "./useTitlesListState";
import { titlesListQuery, useTitlesQuery } from "./useTitlesQuery";
import type { GQLTitlesListItemFragment } from "./useTitlesQuery.generated";

export interface TitlesViewProps {
    libraryType: GQLLibraryType;
    titles: GQLTitlesListItemFragment[];
    loading: boolean;
    state: TitlesListState;
    onChange: (change: Partial<TitlesListState>) => void;
    emptyState: ReactNode;
    /** Without it, titles cannot be reloaded because the metadata source is not set up */
    onRefresh?: (title: GQLTitlesListItemFragment) => void;
    onChangeImages: (title: GQLTitlesListItemFragment) => void;
    onMatch: (title: GQLTitlesListItemFragment) => void;
}

export interface CatalogScrollPosition {
    current: number;
}

interface TitlesListProps {
    /** Keeps the position while a title is open */
    catalogScrollPosition: CatalogScrollPosition;
    libraryId: string;
    libraryType: GQLLibraryType;
    isScanning: boolean;
}

export function TitlesList({ libraryId, libraryType, isScanning, catalogScrollPosition }: TitlesListProps) {
    const client = useApolloClient();
    const [view, setView] = useStoredState<TitlesView>("TitlesListView", "catalog");
    const [state, changeState] = useTitlesListState();
    const [titleToChangeImages, setTitleToChangeImages] = useState<GQLTitlesListItemFragment>();
    const [titleToMatch, setTitleToMatch] = useState<GQLTitlesListItemFragment>();

    const { search, filter, page, pageSize } = state;
    const isCatalog = view === "catalog";
    const { data, previousData, loading, error, refetch } = useTitlesQuery({
        libraryId,
        isScanning,
        state,
        // The catalog loads its other titles itself
        ...(isCatalog ? { offset: 0, limit: CATALOG_PAGE_SIZE } : { offset: page * pageSize, limit: pageSize }),
    });
    // Also the titles that the catalog loaded while scrolling
    const refetchAll = useCallback(async () => {
        await client.refetchQueries({ include: [titlesListQuery] }).catch(() => {
            // Shown with `error`
        });
    }, [client]);
    useEffect(() => {
        if (!isScanning) {
            refetchAll();
        }
    }, [isScanning, refetchAll]);
    const refreshTitle = useRefreshTitle({ onRefreshed: refetchAll });

    const hasFilter = Boolean(search.trim()) || Object.values(filter).some((values) => values.length > 0);
    const visibleData = data ?? previousData;
    const totalCount = visibleData?.titles.totalCount ?? 0;
    const viewProps: TitlesViewProps = {
        libraryType,
        titles: visibleData?.titles.nodes ?? [],
        loading: loading && !isScanning,
        state,
        onChange: changeState,
        emptyState: hasFilter ? <NoResults onReset={() => changeState({ search: "", filter: emptyTitlesFilter })} /> : <NoTitles />,
        onRefresh: visibleData?.isMetadataSourceConfigured ? refreshTitle : undefined,
        onChangeImages: setTitleToChangeImages,
        onMatch: setTitleToMatch,
    };

    return (
        <Root variant="outlined">
            <TitlesToolbar
                libraryId={libraryId}
                libraryType={libraryType}
                state={state}
                onChange={changeState}
                view={view}
                onViewChange={(nextView) => {
                    setView(nextView);
                    // Pages have another size in the other view
                    changeState({ page: 0 });
                }}
            />
            <Content>
                {error ? (
                    <QueryError error={error} onRetry={() => refetch()} />
                ) : isCatalog ? (
                    <TitlesCatalog
                        {...viewProps}
                        libraryId={libraryId}
                        isScanning={isScanning}
                        totalCount={totalCount}
                        scrollPosition={catalogScrollPosition}
                    />
                ) : (
                    <TitlesTable {...viewProps} />
                )}
            </Content>
            {totalCount > 0 &&
                (isCatalog ? (
                    <TitleCount totalCount={totalCount} />
                ) : (
                    <TitlesPagination totalCount={totalCount} state={state} onChange={changeState} />
                ))}
            {titleToChangeImages && <TitleImagesDialog title={titleToChangeImages} onClose={() => setTitleToChangeImages(undefined)} />}
            {titleToMatch && <TitleMatchDialog title={titleToMatch} onClose={() => setTitleToMatch(undefined)} onMatched={refetchAll} />}
        </Root>
    );
}

function NoTitles() {
    return (
        <EmptyState
            icon={<Video />}
            title={<FormattedMessage id="library.titlesList.empty.title" defaultMessage="No media yet" />}
            description={
                <FormattedMessage
                    id="library.titlesList.empty.description"
                    defaultMessage="Videos appear here after they are copied into a folder of the library and scanned."
                />
            }
        />
    );
}

function NoResults({ onReset }: { onReset: () => void }) {
    return (
        <EmptyState
            icon={<Video />}
            title={<FormattedMessage id="library.titlesList.noResults.title" defaultMessage="Nothing found" />}
            description={
                <FormattedMessage id="library.titlesList.noResults.description" defaultMessage="No title matches the search and the filter." />
            }
            action={
                <Button variant="outlined" startIcon={<Reset />} onClick={onReset}>
                    <FormattedMessage id="library.titlesList.noResults.reset" defaultMessage="Reset search and filter" />
                </Button>
            }
        />
    );
}

const Root = styled(Paper)({
    display: "flex",
    flexDirection: "column",
    height: "100%",
    minHeight: 400,
});

const Content = styled("div")({
    flex: 1,
    minHeight: 0,
});
