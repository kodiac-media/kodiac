import {
    FillSpace,
    FullHeightContent,
    RouterTab,
    RouterTabs,
    SaveBoundary,
    SaveBoundarySaveButton,
    Stack,
    StackMainContent,
    StackPage,
    StackSwitch,
    StackToolbar,
    ToolbarActions,
    ToolbarAutomaticTitleItem,
    ToolbarBackButton,
} from "@dextinity/admin";
import { ContentScopeIndicator } from "@dextinity/cms-admin";
import { FormattedMessage } from "react-intl";

import { LibrariesGrid } from "./LibrariesGrid";
import { LibraryForm } from "./LibraryForm";
import { ProblemFilesGrid } from "./ProblemFilesGrid";

function LibraryFormToolbar() {
    return (
        <StackToolbar scopeIndicator={<ContentScopeIndicator global />}>
            <ToolbarBackButton />
            <ToolbarAutomaticTitleItem />
            <FillSpace />
            <ToolbarActions>
                <SaveBoundarySaveButton />
            </ToolbarActions>
        </StackToolbar>
    );
}

export function LibrariesPage() {
    return (
        <Stack topLevelTitle={<FormattedMessage id="library.librariesPage.title" defaultMessage="Libraries" />}>
            <StackSwitch>
                <StackPage name="grid">
                    <StackToolbar scopeIndicator={<ContentScopeIndicator global />}>
                        <ToolbarAutomaticTitleItem />
                    </StackToolbar>
                    <StackMainContent fullHeight>
                        <LibrariesGrid />
                    </StackMainContent>
                </StackPage>
                <StackPage name="add" title={<FormattedMessage id="library.librariesPage.add" defaultMessage="New library" />}>
                    <SaveBoundary>
                        <LibraryFormToolbar />
                        <StackMainContent>
                            <LibraryForm />
                        </StackMainContent>
                    </SaveBoundary>
                </StackPage>
                <StackPage name="edit" title={<FormattedMessage id="library.librariesPage.edit" defaultMessage="Edit library" />}>
                    {(id) => (
                        <SaveBoundary>
                            <LibraryFormToolbar />
                            <StackMainContent>
                                <RouterTabs>
                                    <RouterTab
                                        forceRender
                                        path=""
                                        label={<FormattedMessage id="library.librariesPage.settings" defaultMessage="Settings" />}
                                    >
                                        <LibraryForm id={id} />
                                    </RouterTab>
                                    <RouterTab
                                        path="/problems"
                                        label={<FormattedMessage id="library.librariesPage.problems" defaultMessage="Problems" />}
                                    >
                                        <FullHeightContent>
                                            <ProblemFilesGrid libraryId={id} />
                                        </FullHeightContent>
                                    </RouterTab>
                                </RouterTabs>
                            </StackMainContent>
                        </SaveBoundary>
                    )}
                </StackPage>
            </StackSwitch>
        </Stack>
    );
}
