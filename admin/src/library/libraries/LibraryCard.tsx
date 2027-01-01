import { gql, useMutation } from "@apollo/client";
import { LocalErrorScopeApolloContext, messages, PrettyBytes, StackLink, useStackSwitchApi } from "@dextinity/admin";
import { Close, Edit, Image, Reload } from "@dextinity/admin-icons";
import { ButtonBase, Paper, Typography } from "@mui/material";
import { styled } from "@mui/material/styles";
import { ActionsMenu, contextMenuArea } from "@src/common/ActionsMenu";
import { DeleteDialog } from "@src/common/DeleteDialog";
import { useFeedbackSnackbar } from "@src/common/feedback/useFeedbackSnackbar";
import type { GQLLibraryType } from "@src/graphql.generated";
import { type ReactNode, useState } from "react";
import { FormattedMessage } from "react-intl";

import { libraryScanStateFragment } from "../enums/LibraryScanProgress";
import { LibraryBanner, libraryBannerFragment } from "./LibraryBanner";
import { LibraryBannerDialog } from "./LibraryBannerDialog";
import type { GQLDeleteLibraryMutation, GQLDeleteLibraryMutationVariables, GQLLibraryCardFragment } from "./LibraryCard.generated";
import { LIBRARY_SETTINGS_SUB_URL } from "./LibraryPage";
import { LibraryScanInfo } from "./LibraryScanInfo";
import { useRecognizeAgain } from "./useRecognizeAgain";
import { useScanLibrary } from "./useScanLibrary";
import { useScanLogAction } from "./useScanLogAction";
import { useStopLibraryScan } from "./useStopLibraryScan";

export const libraryCardFragment = gql`
    fragment LibraryCard on Library {
        id
        name
        type
        titleCount
        fileSize
        problemCount
        scannedAt
        ...LibraryScanState
        ...LibraryBanner
    }
    ${libraryScanStateFragment}
    ${libraryBannerFragment}
`;

const deleteLibraryMutation = gql`
    mutation DeleteLibrary($id: ID!) {
        deleteLibrary(id: $id)
    }
`;

export function LibraryCard({ library }: { library: GQLLibraryCardFragment }) {
    const { id, name, type, titleCount, fileSize, problemCount, scanStatus, scanError, scanProgress, scannedAt } = library;

    return (
        <Root variant="outlined" {...contextMenuArea}>
            <LibraryBanner library={library} />
            <Content>
                <Typography color="textSecondary">
                    {titleCounts[type](titleCount)}
                    {" · "}
                    <PrettyBytes value={fileSize} />
                </Typography>
                <Footer>
                    <LibraryScanInfo
                        status={scanStatus}
                        error={scanError}
                        progress={scanProgress}
                        problemCount={problemCount}
                        scannedAt={scannedAt}
                    />
                    <Menu>
                        <LibraryMenu library={library} />
                    </Menu>
                </Footer>
            </Content>
            <CardLink component={StackLink} pageName="library" payload={id} aria-label={name} />
        </Root>
    );
}

function LibraryMenu({
    library: { id, name, type, titleCount, scanStatus, scanProgress, scanRunId, bannerTitle },
}: {
    library: GQLLibraryCardFragment;
}) {
    const stackSwitchApi = useStackSwitchApi();
    const { showSuccess } = useFeedbackSnackbar();
    const { scan } = useScanLibrary({ id, name });
    const { stop } = useStopLibraryScan({ id, name });
    const scanLogAction = useScanLogAction(scanRunId);
    const { recognizeAgainAction, recognizeAgainDialog } = useRecognizeAgain({ id, name, type, isScanning: scanStatus === "running" });
    const [deleteLibrary] = useMutation<GQLDeleteLibraryMutation, GQLDeleteLibraryMutationVariables>(deleteLibraryMutation, {
        variables: { id },
        context: LocalErrorScopeApolloContext,
        refetchQueries: ["LibrariesOverview"],
    });
    const [openDialog, setOpenDialog] = useState<"banner" | "delete">();
    const closeDialog = () => setOpenDialog(undefined);

    return (
        <>
            <ActionsMenu
                actions={[
                    {
                        label: <FormattedMessage {...messages.edit} />,
                        icon: <Edit />,
                        onClick: () => stackSwitchApi.activatePage("library", id, LIBRARY_SETTINGS_SUB_URL),
                    },
                    scanStatus === "running"
                        ? {
                              label: <FormattedMessage id="library.stopScan" defaultMessage="Stop scan" />,
                              icon: <Close />,
                              disabled: scanProgress?.isStopping,
                              onClick: stop,
                          }
                        : {
                              label: <FormattedMessage id="library.scan" defaultMessage="Scan now" />,
                              icon: <Reload />,
                              onClick: scan,
                          },
                    ...recognizeAgainAction,
                    ...scanLogAction,
                    {
                        label: <FormattedMessage id="library.changeBanner" defaultMessage="Change image" />,
                        icon: <Image />,
                        disabled: !bannerTitle,
                        onClick: () => setOpenDialog("banner"),
                    },
                ]}
                onDelete={() => setOpenDialog("delete")}
            />
            {recognizeAgainDialog}
            <LibraryBannerDialog libraryId={id} libraryName={name} open={openDialog === "banner"} onClose={closeDialog} />
            <DeleteDialog
                open={openDialog === "delete"}
                entityName={<FormattedMessage id="library.entityName" defaultMessage="library" />}
                objectName={name}
                deletedItems={[
                    {
                        count: titleCount,
                        label: titleCounts[type](titleCount),
                        description: (
                            <FormattedMessage
                                id="library.deleteDialog.titles"
                                defaultMessage="Including metadata, manual changes and playback states."
                            />
                        ),
                    },
                ]}
                note={<FormattedMessage id="library.deleteDialog.filesStay" defaultMessage="The files stay on the disk." />}
                onDelete={async () => {
                    await deleteLibrary();
                    closeDialog();
                    showSuccess(<FormattedMessage id="library.deleted" defaultMessage="Library “{name}” deleted" values={{ name }} />);
                }}
                onClose={closeDialog}
            />
        </>
    );
}

function TitleCount({ count }: { count: number }) {
    return <FormattedMessage id="library.titleCount.titles" defaultMessage="{count, plural, one {# title} other {# titles}}" values={{ count }} />;
}

const titleCounts: Record<GQLLibraryType, (count: number) => ReactNode> = {
    movies: (count) => (
        <FormattedMessage id="library.titleCount.movies" defaultMessage="{count, plural, one {# movie} other {# movies}}" values={{ count }} />
    ),
    series: (count) => (
        <FormattedMessage id="library.titleCount.series" defaultMessage="{count, plural, one {# series} other {# series}}" values={{ count }} />
    ),
    anime: (count) => <TitleCount count={count} />,
    mixed: (count) => <TitleCount count={count} />,
};

const Root = styled(Paper)(({ theme }) => ({
    position: "relative",
    display: "flex",
    flexDirection: "column",
    overflow: "hidden",
    "&:hover, &:has(a:focus-visible)": { outline: `2px solid ${theme.palette.primary.main}` },
}));

const Content = styled("div")(({ theme }) => ({
    display: "flex",
    flexGrow: 1,
    flexDirection: "column",
    justifyContent: "space-between",
    gap: theme.spacing(3),
    padding: theme.spacing(4),
}));

const Footer = styled("div")(({ theme }) => ({
    display: "flex",
    alignItems: "flex-end",
    gap: theme.spacing(2),
    "& > :first-of-type": { flexGrow: 1 },
}));

// The link covers the card, so everything else that can be used has to be above it
const CardLink = styled(ButtonBase)({
    position: "absolute",
    inset: 0,
}) as typeof ButtonBase;

const Menu = styled("div")({
    position: "relative",
    zIndex: 1,
    // Aligns the icon with the edge of the content without making the row higher
    margin: "-8px -8px -8px 0",
});
