import {
    FillSpace,
    SaveBoundary,
    SaveBoundarySaveButton,
    Stack,
    StackMainContent,
    StackToolbar,
    ToolbarActions,
    ToolbarAutomaticTitleItem,
} from "@dextinity/admin";
import { ContentScopeIndicator } from "@dextinity/cms-admin";
import { FormattedMessage } from "react-intl";

import { MetadataSettingsForm } from "./MetadataSettingsForm";

export function SettingsPage() {
    return (
        <Stack topLevelTitle={<FormattedMessage id="settings.title" defaultMessage="Settings" />}>
            <SaveBoundary>
                <StackToolbar scopeIndicator={<ContentScopeIndicator global />}>
                    <ToolbarAutomaticTitleItem />
                    <FillSpace />
                    <ToolbarActions>
                        <SaveBoundarySaveButton />
                    </ToolbarActions>
                </StackToolbar>
                <StackMainContent>
                    <MetadataSettingsForm />
                </StackMainContent>
            </SaveBoundary>
        </Stack>
    );
}
