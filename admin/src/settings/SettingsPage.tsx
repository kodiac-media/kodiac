import { SaveBoundary, SaveBoundarySaveButton, Stack, StackMainContent } from "@dextinity/admin";
import { styled } from "@mui/material/styles";
import { PageHeader } from "@src/common/PageHeader";
import { FormattedMessage } from "react-intl";

import { GeneralSettingsForm } from "./GeneralSettingsForm";
import { MetadataSettingsForm } from "./MetadataSettingsForm";

export function SettingsPage() {
    return (
        <Stack topLevelTitle={<FormattedMessage id="menu.settings" defaultMessage="Settings" />}>
            <SaveBoundary>
                <PageHeader
                    isTopLevel
                    title={<FormattedMessage id="menu.settings" defaultMessage="Settings" />}
                    actions={<SaveBoundarySaveButton />}
                />
                <StackMainContent>
                    <Sections>
                        <GeneralSettingsForm />
                        <MetadataSettingsForm />
                    </Sections>
                </StackMainContent>
            </SaveBoundary>
        </Stack>
    );
}

const Sections = styled("div")(({ theme }) => ({
    display: "grid",
    gap: theme.spacing(4),
}));
