import { gql, useQuery } from "@apollo/client";
import {
    Button,
    FullHeightContent,
    Loading,
    LocalErrorScopeApolloContext,
    RouterTab,
    RouterTabs,
    SaveBoundary,
    SaveBoundarySaveButton,
    StackMainContent,
    StackPage,
    StackPageTitle,
    StackSwitch,
} from "@dextinity/admin";
import { Close, Reload } from "@dextinity/admin-icons";
import { ActionsMenu } from "@src/common/ActionsMenu";
import { CenteredContent } from "@src/common/CenteredContent";
import { PageHeader } from "@src/common/PageHeader";
import { QueryError } from "@src/common/QueryError";
import { useEffect, useRef, useState } from "react";
import { FormattedMessage, useIntl } from "react-intl";
import { useLocation } from "react-router-dom";

import { libraryScanStateFragment } from "../enums/LibraryScanProgress";
import { LibraryScanStatusChip } from "../enums/LibraryScanStatusChip";
import { LibraryType } from "../enums/LibraryType";
import { TitlePage } from "../titles/TitlePage";
import { type CatalogScrollPosition, TitlesList } from "../titles/TitlesList";
import { LibraryForm } from "./LibraryForm";
import type { GQLLibraryPageItemFragment, GQLLibraryPageQuery, GQLLibraryPageQueryVariables } from "./LibraryPage.generated";
import { ProblemFilesAlert } from "./ProblemFilesAlert";
import { useRecognizeAgain } from "./useRecognizeAgain";
import { useScanLibrary } from "./useScanLibrary";
import { useScanLogAction } from "./useScanLogAction";
import { useStopLibraryScan } from "./useStopLibraryScan";

const POLL_INTERVAL_MS = 2000;
const SETTINGS_PATH = "/settings";
/** Includes the paths that `StackSwitch` and `SaveBoundary` add */
export const LIBRARY_SETTINGS_SUB_URL = `index/save${SETTINGS_PATH}`;

const libraryPageQuery = gql`
    query LibraryPage($id: ID!) {
        library(id: $id) {
            ...LibraryPageItem
        }
    }
    fragment LibraryPageItem on Library {
        id
        name
        type
        problemCount
        ...LibraryScanState
    }
    ${libraryScanStateFragment}
`;

export function LibraryPage({ id }: { id: string }) {
    const intl = useIntl();
    // The overview is not mounted while a title is open
    const catalogScrollPosition = useRef(0);
    const { data, error, refetch, startPolling, stopPolling } = useQuery<GQLLibraryPageQuery, GQLLibraryPageQueryVariables>(libraryPageQuery, {
        variables: { id },
        context: LocalErrorScopeApolloContext,
        fetchPolicy: "cache-and-network",
    });
    const library = data?.library;
    const isScanning = library?.scanStatus === "running";

    useEffect(() => {
        if (isScanning) {
            startPolling(POLL_INTERVAL_MS);
        }
        return stopPolling;
    }, [isScanning, startPolling, stopPolling]);

    const title = library?.name ?? intl.formatMessage({ id: "library.libraryPage.title", defaultMessage: "Library" });

    // `StackSwitch` is also rendered while loading. Otherwise the stack saves the URL of the subpage for this
    // breadcrumb when a title is opened directly, and the way back leads to the same title.
    return (
        <StackPageTitle title={title}>
            <StackSwitch>
                <StackPage name="overview">
                    {library ? (
                        <LibraryOverview library={library} catalogScrollPosition={catalogScrollPosition} />
                    ) : (
                        <>
                            <PageHeader title={title} />
                            <StackMainContent>
                                <CenteredContent>{error ? <QueryError error={error} onRetry={() => refetch()} /> : <Loading />}</CenteredContent>
                            </StackMainContent>
                        </>
                    )}
                </StackPage>
                <StackPage name="media">{(titleId) => <TitlePage id={titleId} />}</StackPage>
            </StackSwitch>
        </StackPageTitle>
    );
}

interface LibraryOverviewProps {
    library: GQLLibraryPageItemFragment;
    catalogScrollPosition: CatalogScrollPosition;
}

function LibraryOverview({ library, catalogScrollPosition }: LibraryOverviewProps) {
    const { id, name, type, scanStatus, scanError, scanProgress, scanRunId, problemCount } = library;
    const isSettingsTab = useLocation().pathname.endsWith(SETTINGS_PATH);
    // The form stays mounted for unsaved changes, but doesn't have to load before it is needed
    const [wasSettingsOpened, setWasSettingsOpened] = useState(isSettingsTab);
    if (isSettingsTab && !wasSettingsOpened) {
        setWasSettingsOpened(true);
    }
    const { scan, loading: isStarting } = useScanLibrary({ id, name });
    const { stop, loading: isStopping } = useStopLibraryScan({ id, name });
    const scanLogAction = useScanLogAction(scanRunId);
    const isScanning = scanStatus === "running";
    const { recognizeAgainAction, recognizeAgainDialog } = useRecognizeAgain({ id, name, type, isScanning });
    const moreActions = [...recognizeAgainAction, ...scanLogAction];
    // Mounts the save button again, because it would show an error when the user cancels
    const [canceledSaves, setCanceledSaves] = useState(0);

    return (
        <SaveBoundary>
            <PageHeader
                title={name}
                status={<LibraryScanStatusChip status={scanStatus} error={scanError} progress={scanProgress} problemCount={problemCount} />}
                actions={
                    isSettingsTab ? (
                        <SaveBoundarySaveButton key={canceledSaves} />
                    ) : (
                        <>
                            {moreActions.length > 0 && <ActionsMenu hasLabel actions={moreActions} />}
                            {isScanning ? (
                                <Button responsive startIcon={<Close />} disabled={isStopping || scanProgress?.isStopping} onClick={stop}>
                                    <FormattedMessage id="library.stopScan" defaultMessage="Stop scan" />
                                </Button>
                            ) : (
                                <Button responsive startIcon={<Reload />} disabled={isStarting} onClick={scan}>
                                    <FormattedMessage id="library.scan" defaultMessage="Scan now" />
                                </Button>
                            )}
                        </>
                    )
                }
            />
            {recognizeAgainDialog}
            <StackMainContent>
                <RouterTabs>
                    <RouterTab
                        path=""
                        label={
                            type === "mixed" ? (
                                <FormattedMessage id="library.libraryPage.titles" defaultMessage="Titles" />
                            ) : (
                                <LibraryType value={type} />
                            )
                        }
                    >
                        {problemCount > 0 && <ProblemFilesAlert libraryId={id} count={problemCount} />}
                        {/* `FullHeightContent` measures its position only once, so it has to be mounted again when the alert appears */}
                        <FullHeightContent key={problemCount > 0 ? "with-alert" : "without-alert"}>
                            <TitlesList libraryId={id} libraryType={type} isScanning={isScanning} catalogScrollPosition={catalogScrollPosition} />
                        </FullHeightContent>
                    </RouterTab>
                    <RouterTab
                        forceRender
                        path={SETTINGS_PATH}
                        label={<FormattedMessage id="library.libraryPage.settings" defaultMessage="Settings" />}
                    >
                        {wasSettingsOpened && <LibraryForm id={id} onSaveCanceled={() => setCanceledSaves((count) => count + 1)} />}
                    </RouterTab>
                </RouterTabs>
            </StackMainContent>
        </SaveBoundary>
    );
}
