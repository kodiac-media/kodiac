import { gql, useQuery } from "@apollo/client";
import { Button, Loading, Stack, StackMainContent, StackPage, StackSwitch, useEditDialog } from "@dextinity/admin";
import { Add, Video } from "@dextinity/admin-icons";
import { DialogContent } from "@mui/material";
import { styled } from "@mui/material/styles";
import { EmptyState } from "@src/common/EmptyState";
import { PageHeader } from "@src/common/PageHeader";
import { useEffect } from "react";
import { FormattedMessage, useIntl } from "react-intl";

import { MetadataSourceMissingAlert } from "../MetadataSourceMissingAlert";
import type { GQLLibrariesOverviewQuery, GQLLibrariesOverviewQueryVariables } from "./LibrariesPage.generated";
import { LibraryCard, libraryCardFragment } from "./LibraryCard";
import { LibraryForm } from "./LibraryForm";
import { LibraryPage } from "./LibraryPage";

const POLL_INTERVAL_MS = 2000;

const librariesOverviewQuery = gql`
    query LibrariesOverview {
        isMetadataSourceConfigured
        libraries {
            id
            scanStatus
            ...LibraryCard
        }
    }
    ${libraryCardFragment}
`;

export function LibrariesPage() {
    return (
        <Stack topLevelTitle={<FormattedMessage id="menu.library" defaultMessage="Library" />}>
            <StackSwitch>
                <StackPage name="grid">
                    <LibrariesOverview />
                </StackPage>
                <StackPage name="library">{(id) => <LibraryPage id={id} />}</StackPage>
            </StackSwitch>
        </Stack>
    );
}

function LibrariesOverview() {
    const intl = useIntl();
    const [AddDialog, , addDialogApi] = useEditDialog();
    const { data, error, startPolling, stopPolling } = useQuery<GQLLibrariesOverviewQuery, GQLLibrariesOverviewQueryVariables>(
        librariesOverviewQuery,
        { fetchPolicy: "cache-and-network" },
    );
    const isScanning = data?.libraries.some(({ scanStatus }) => scanStatus === "running") ?? false;

    useEffect(() => {
        if (isScanning) {
            startPolling(POLL_INTERVAL_MS);
        }
        return stopPolling;
    }, [isScanning, startPolling, stopPolling]);

    if (error) {
        throw error;
    }

    const isEmpty = data?.libraries.length === 0;
    const addButton = (
        <Button responsive startIcon={<Add />} onClick={() => addDialogApi.openAddDialog()}>
            <FormattedMessage id="library.addLibrary" defaultMessage="Add library" />
        </Button>
    );

    return (
        <>
            <PageHeader isTopLevel title={<FormattedMessage id="menu.library" defaultMessage="Library" />} actions={data && !isEmpty && addButton} />
            <StackMainContent>
                {!data && <Loading behavior="fillPageHeight" />}
                {data && !data.isMetadataSourceConfigured && <MetadataSourceMissingAlert sx={{ marginBottom: 4 }} />}
                {isEmpty && (
                    <EmptyState
                        icon={<Video />}
                        title={<FormattedMessage id="library.empty.title" defaultMessage="No libraries yet" />}
                        description={
                            <FormattedMessage
                                id="library.empty.description"
                                defaultMessage="A library consists of one or more folders with movies, series or anime. Kodiac scans them and loads the metadata."
                            />
                        }
                        action={addButton}
                    />
                )}
                <Cards>
                    {data?.libraries.map((library) => (
                        <LibraryCard key={library.id} library={library} />
                    ))}
                </Cards>
            </StackMainContent>
            <AddDialog
                title={intl.formatMessage({ id: "library.addLibrary", defaultMessage: "Add library" })}
                componentsProps={{ dialog: { maxWidth: "md", fullWidth: true } }}
            >
                <DialogContent>
                    <LibraryForm />
                </DialogContent>
            </AddDialog>
        </>
    );
}

const Cards = styled("div")(({ theme }) => ({
    display: "grid",
    gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 380px), 1fr))",
    gap: theme.spacing(4),
}));
