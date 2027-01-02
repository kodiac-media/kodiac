import { gql, useApolloClient, useQuery } from "@apollo/client";
import { Loading, LocalErrorScopeApolloContext, MainContent, Savable, SaveBoundary, SaveBoundarySaveButton, Stack } from "@dextinity/admin";
import {
    BlockAdminComponentRoot,
    type BlockState,
    IFrameBridgeProvider,
    resolveHasSaveConflict,
    SplitPreview,
    useBlockContext,
    useBlockPreview,
    useContentScope,
    useSaveConflict,
    useSiteConfig,
} from "@dextinity/cms-admin";
import { CenteredContent } from "@src/common/CenteredContent";
import { PageHeader } from "@src/common/PageHeader";
import { QueryError } from "@src/common/QueryError";
import isEqual from "lodash.isequal";
import { useState } from "react";
import { FormattedMessage } from "react-intl";
import { useRouteMatch } from "react-router";

import { HeaderContentBlock } from "./blocks/HeaderContentBlock";
import type {
    GQLEditHeaderQuery,
    GQLEditHeaderQueryVariables,
    GQLHeaderUpdatedAtQuery,
    GQLHeaderUpdatedAtQueryVariables,
    GQLSaveHeaderMutation,
    GQLSaveHeaderMutationVariables,
} from "./EditHeaderPage.generated";

const editHeaderQuery = gql`
    query EditHeader {
        header {
            id
            content
            updatedAt
        }
    }
`;

const headerUpdatedAtQuery = gql`
    query HeaderUpdatedAt {
        header {
            id
            updatedAt
        }
    }
`;

const saveHeaderMutation = gql`
    mutation SaveHeader($input: HeaderInput!, $lastUpdatedAt: DateTime) {
        saveHeader(input: $input, lastUpdatedAt: $lastUpdatedAt) {
            id
            content
            updatedAt
        }
    }
`;

export function EditHeaderPage() {
    const match = useRouteMatch();
    const { data, error, refetch } = useQuery<GQLEditHeaderQuery, GQLEditHeaderQueryVariables>(editHeaderQuery, {
        // The form takes over the data only once, so it must not come from the cache
        fetchPolicy: "network-only",
        context: LocalErrorScopeApolloContext,
    });

    return (
        <Stack topLevelTitle={<FormattedMessage id="menu.header" defaultMessage="Header" />}>
            <SaveBoundary subRoutePath={match.url}>
                <PageHeader isTopLevel title={<FormattedMessage id="menu.header" defaultMessage="Header" />} actions={<SaveBoundarySaveButton />} />
                <MainContent disablePaddingBottom>
                    {data ? (
                        <HeaderEditor header={data.header} onReload={async () => (await refetch()).data.header} />
                    ) : (
                        <CenteredContent>{error ? <QueryError error={error} onRetry={() => refetch()} /> : <Loading />}</CenteredContent>
                    )}
                </MainContent>
            </SaveBoundary>
        </Stack>
    );
}

type Header = GQLEditHeaderQuery["header"];
type HeaderContentState = BlockState<typeof HeaderContentBlock>;

interface HeaderEditorProps {
    header: Header;
    onReload: () => Promise<Header>;
}

/** Until the header was saved for the first time, it is `null`. */
function createState(header: Header): HeaderContentState {
    return header ? HeaderContentBlock.input2State(header.content) : HeaderContentBlock.defaultValues();
}

function HeaderEditor({ header, onReload }: HeaderEditorProps) {
    const client = useApolloClient();
    const match = useRouteMatch();
    const { scope } = useContentScope();
    const siteConfig = useSiteConfig({ scope });
    const previewApi = useBlockPreview();
    const blockContext = useBlockContext();

    const [saved, setSaved] = useState(() => ({ state: createState(header), updatedAt: header?.updatedAt }));
    const [state, setState] = useState(saved.state);
    const hasChanges = !isEqual(HeaderContentBlock.state2Output(saved.state), HeaderContentBlock.state2Output(state));

    const reload = async () => {
        const latestHeader = await onReload();
        const latestState = createState(latestHeader);
        setState(latestState);
        setSaved({ state: latestState, updatedAt: latestHeader?.updatedAt });
    };

    const saveConflict = useSaveConflict({
        checkConflict: async () => {
            const { data } = await client.query<GQLHeaderUpdatedAtQuery, GQLHeaderUpdatedAtQueryVariables>({
                query: headerUpdatedAtQuery,
                fetchPolicy: "no-cache",
                context: LocalErrorScopeApolloContext,
            });
            const wasCreatedMeanwhile = !saved.updatedAt && data.header !== null;
            return wasCreatedMeanwhile || resolveHasSaveConflict(saved.updatedAt, data.header?.updatedAt);
        },
        hasChanges: () => hasChanges,
        loadLatestVersion: reload,
        onDiscardButtonPressed: reload,
    });

    const save = async () => {
        if (!(await HeaderContentBlock.isValid(state)) || (await saveConflict.checkForConflicts())) {
            return false;
        }
        const { data } = await client.mutate<GQLSaveHeaderMutation, GQLSaveHeaderMutationVariables>({
            mutation: saveHeaderMutation,
            variables: { input: { content: HeaderContentBlock.state2Output(state) }, lastUpdatedAt: saved.updatedAt },
        });
        setSaved({ state, updatedAt: data?.saveHeader.updatedAt });
        return true;
    };

    const previewUrl = `${siteConfig.blockPreviewBaseUrl}/header`;

    return (
        <>
            <Savable hasChanges={hasChanges} doSave={save} doReset={() => setState(saved.state)} />
            <IFrameBridgeProvider key={previewUrl}>
                <SplitPreview
                    url={previewUrl}
                    previewState={HeaderContentBlock.createPreviewState(state, {
                        ...blockContext,
                        parentUrl: match.url,
                        showVisibleOnly: previewApi.showOnlyVisible,
                    })}
                    previewApi={previewApi}
                >
                    <BlockAdminComponentRoot title={<FormattedMessage id="menu.header" defaultMessage="Header" />}>
                        <HeaderContentBlock.AdminComponent state={state} updateState={setState} />
                    </BlockAdminComponentRoot>
                </SplitPreview>
            </IFrameBridgeProvider>
            {saveConflict.dialogs}
        </>
    );
}
