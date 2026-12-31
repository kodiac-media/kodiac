import { gql, useApolloClient } from "@apollo/client";
import { CrudContextMenu, PrettyBytes, RowActionsItem, StackLink } from "@dextinity/admin";
import { Image, Reload } from "@dextinity/admin-icons";
import { ButtonBase, Paper, Typography } from "@mui/material";
import { styled } from "@mui/material/styles";
import { useSuccessSnackbar } from "@src/common/feedback/useSuccessSnackbar";
import type { GQLLibraryType } from "@src/graphql.generated";
import { type ReactNode, useState } from "react";
import { FormattedMessage } from "react-intl";

import { LibraryBanner, libraryBannerFragment } from "./LibraryBanner";
import { LibraryBannerDialog } from "./LibraryBannerDialog";
import type {
    GQLDeleteLibraryMutation,
    GQLDeleteLibraryMutationVariables,
    GQLLibraryCardFragment,
    GQLScanLibraryMutation,
    GQLScanLibraryMutationVariables,
} from "./LibraryCard.generated";
import { LibraryScanInfo } from "./LibraryScanInfo";

export const libraryCardFragment = gql`
    fragment LibraryCard on Library {
        id
        name
        type
        titleCount
        fileSize
        problemCount
        scanStatus
        scanError
        scannedAt
        ...LibraryBanner
    }
    ${libraryBannerFragment}
`;

export const scanLibraryMutation = gql`
    mutation ScanLibrary($id: ID!) {
        scanLibrary(id: $id) {
            id
            scanStatus
            scanError
        }
    }
`;

const deleteLibraryMutation = gql`
    mutation DeleteLibrary($id: ID!) {
        deleteLibrary(id: $id)
    }
`;

export function LibraryCard({ library }: { library: GQLLibraryCardFragment }) {
    const { id, name, type, titleCount, fileSize, problemCount, scanStatus, scanError, scannedAt } = library;

    return (
        <Root variant="outlined">
            <LibraryBanner library={library} />
            <Content>
                <Typography color="textSecondary">
                    {titleCounts[type](titleCount)}
                    {" · "}
                    <PrettyBytes value={fileSize} />
                </Typography>
                <Footer>
                    <LibraryScanInfo status={scanStatus} error={scanError} problemCount={problemCount} scannedAt={scannedAt} />
                    <Menu>
                        <LibraryMenu library={library} />
                    </Menu>
                </Footer>
            </Content>
            <CardLink component={StackLink} pageName="library" payload={id} aria-label={name} />
        </Root>
    );
}

function LibraryMenu({ library: { id, name, scanStatus, bannerTitle } }: { library: GQLLibraryCardFragment }) {
    const client = useApolloClient();
    const showSuccess = useSuccessSnackbar();
    const [isBannerDialogOpen, setIsBannerDialogOpen] = useState(false);

    return (
        <>
            <CrudContextMenu
                onDelete={async () => {
                    await client.mutate<GQLDeleteLibraryMutation, GQLDeleteLibraryMutationVariables>({
                        mutation: deleteLibraryMutation,
                        variables: { id },
                    });
                    showSuccess(<FormattedMessage id="library.deleted" defaultMessage="Library “{name}” deleted" values={{ name }} />);
                }}
                refetchQueries={["LibrariesOverview"]}
            >
                <RowActionsItem
                    icon={<Reload />}
                    disabled={scanStatus === "running"}
                    onClick={() =>
                        client.mutate<GQLScanLibraryMutation, GQLScanLibraryMutationVariables>({
                            mutation: scanLibraryMutation,
                            variables: { id },
                            refetchQueries: ["LibrariesOverview"],
                        })
                    }
                >
                    <FormattedMessage id="library.scan" defaultMessage="Scan now" />
                </RowActionsItem>
                <RowActionsItem icon={<Image />} disabled={!bannerTitle} onClick={() => setIsBannerDialogOpen(true)}>
                    <FormattedMessage id="library.changeBanner" defaultMessage="Change image" />
                </RowActionsItem>
            </CrudContextMenu>
            <LibraryBannerDialog libraryId={id} open={isBannerDialogOpen} onClose={() => setIsBannerDialogOpen(false)} />
        </>
    );
}

const titleCounts: Record<GQLLibraryType, (count: number) => ReactNode> = {
    movies: (count) => (
        <FormattedMessage id="library.titleCount.movies" defaultMessage="{count, plural, one {# movie} other {# movies}}" values={{ count }} />
    ),
    series: (count) => (
        <FormattedMessage id="library.titleCount.series" defaultMessage="{count, plural, one {# series} other {# series}}" values={{ count }} />
    ),
    anime: (count) => (
        <FormattedMessage id="library.titleCount.anime" defaultMessage="{count, plural, one {# title} other {# titles}}" values={{ count }} />
    ),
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
