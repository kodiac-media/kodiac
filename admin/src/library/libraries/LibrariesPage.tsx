import { gql, useQuery } from "@apollo/client";
import { Stack, StackMainContent, StackPage, StackSwitch, useEditDialog } from "@dextinity/admin";
import { DialogContent } from "@mui/material";
import { PageHeader } from "@src/common/PageHeader";
import { FormattedMessage, useIntl } from "react-intl";

import { MetadataSourceMissingAlert } from "../MetadataSourceMissingAlert";
import { LibrariesGrid } from "./LibrariesGrid";
import type { GQLMetadataSourceQuery, GQLMetadataSourceQueryVariables } from "./LibrariesPage.generated";
import { LibraryForm } from "./LibraryForm";
import { LibraryPage } from "./LibraryPage";

const metadataSourceQuery = gql`
    query MetadataSource {
        isMetadataSourceConfigured
    }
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
    const { data, error } = useQuery<GQLMetadataSourceQuery, GQLMetadataSourceQueryVariables>(metadataSourceQuery);
    if (error) {
        throw error;
    }

    return (
        <>
            <PageHeader isTopLevel title={<FormattedMessage id="menu.library" defaultMessage="Library" />} />
            {/* `StackMainContent` measures its position only once, so the alert has to be there before it */}
            {data && (
                <>
                    {!data.isMetadataSourceConfigured && <MetadataSourceMissingAlert sx={{ margin: 4, marginBottom: 0 }} />}
                    <StackMainContent fullHeight>
                        <LibrariesGrid onAdd={() => addDialogApi.openAddDialog()} />
                    </StackMainContent>
                </>
            )}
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
