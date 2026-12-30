import { gql, useMutation, useQuery } from "@apollo/client";
import {
    Button,
    FullHeightContent,
    Loading,
    RouterTab,
    RouterTabs,
    SaveBoundary,
    SaveBoundarySaveButton,
    StackMainContent,
    StackPage,
    StackPageTitle,
    StackSwitch,
} from "@dextinity/admin";
import { Reload } from "@dextinity/admin-icons";
import { PageHeader } from "@src/common/PageHeader";
import { useEffect } from "react";
import { FormattedMessage } from "react-intl";
import { useLocation } from "react-router-dom";

import { LibraryScanStatusChip } from "../enums/LibraryScanStatusChip";
import { LibraryType } from "../enums/LibraryType";
import { TitlePage } from "../titles/TitlePage";
import { TitlesGrid } from "../titles/TitlesGrid";
import { scanLibraryMutation } from "./LibrariesGrid";
import type { GQLScanLibraryMutation, GQLScanLibraryMutationVariables } from "./LibrariesGrid.generated";
import { LibraryForm } from "./LibraryForm";
import type { GQLLibraryPageItemFragment, GQLLibraryPageQuery, GQLLibraryPageQueryVariables } from "./LibraryPage.generated";
import { ProblemFilesAlert } from "./ProblemFilesAlert";

const POLL_INTERVAL_MS = 2000;
const SETTINGS_PATH = "/settings";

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
        scanStatus
        scanError
        problemCount
    }
`;

export function LibraryPage({ id }: { id: string }) {
    const { data, error, startPolling, stopPolling } = useQuery<GQLLibraryPageQuery, GQLLibraryPageQueryVariables>(libraryPageQuery, {
        variables: { id },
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

    if (error) {
        throw error;
    }
    if (!library) {
        return <Loading behavior="fillPageHeight" />;
    }

    return (
        <StackPageTitle title={library.name}>
            <StackSwitch>
                <StackPage name="overview">
                    <LibraryOverview library={library} />
                </StackPage>
                <StackPage name="media">{(titleId) => <TitlePage id={titleId} />}</StackPage>
            </StackSwitch>
        </StackPageTitle>
    );
}

function LibraryOverview({ library }: { library: GQLLibraryPageItemFragment }) {
    const { id, name, type, scanStatus, scanError, problemCount } = library;
    const isSettingsTab = useLocation().pathname.endsWith(SETTINGS_PATH);
    const [scan, { loading }] = useMutation<GQLScanLibraryMutation, GQLScanLibraryMutationVariables>(scanLibraryMutation, { variables: { id } });
    const isScanning = scanStatus === "running";

    return (
        <SaveBoundary>
            <PageHeader
                title={name}
                status={<LibraryScanStatusChip status={scanStatus} error={scanError} problemCount={problemCount} />}
                actions={
                    isSettingsTab ? (
                        <SaveBoundarySaveButton />
                    ) : (
                        <Button variant="secondary" startIcon={<Reload />} disabled={loading || isScanning} onClick={() => scan()}>
                            <FormattedMessage id="library.scan" defaultMessage="Scan now" />
                        </Button>
                    )
                }
            />
            <StackMainContent>
                <RouterTabs>
                    <RouterTab path="" label={<LibraryType value={type} />}>
                        {problemCount > 0 && <ProblemFilesAlert libraryId={id} count={problemCount} />}
                        {/* `FullHeightContent` measures its position only once, so it has to be mounted again when the alert appears */}
                        <FullHeightContent key={problemCount > 0 ? "with-alert" : "without-alert"}>
                            <TitlesGrid libraryId={id} libraryType={type} isScanning={isScanning} />
                        </FullHeightContent>
                    </RouterTab>
                    <RouterTab
                        forceRender
                        path={SETTINGS_PATH}
                        label={<FormattedMessage id="library.libraryPage.settings" defaultMessage="Settings" />}
                    >
                        <LibraryForm id={id} />
                    </RouterTab>
                </RouterTabs>
            </StackMainContent>
        </SaveBoundary>
    );
}
