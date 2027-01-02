import { type DocumentNode, useApolloClient, useQuery } from "@apollo/client";
import { Loading, LocalErrorScopeApolloContext, MainContent, Savable, SaveBoundary, SaveBoundarySaveButton, Stack } from "@dextinity/admin";
import {
    BlockAdminComponentRoot,
    type BlockInterface,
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
import { type ReactNode, useState } from "react";
import { useRouteMatch } from "react-router";

interface SitePart<Input> {
    id: string;
    content: Input;
    updatedAt: string;
}

interface SitePartQuery<Input> {
    /** `null` until it was saved for the first time */
    sitePart: SitePart<Input> | null;
}

interface SitePartMutation<Input> {
    sitePart: SitePart<Input>;
}

interface SitePartMutationVariables<Output> {
    input: { content: Output };
    lastUpdatedAt?: string;
}

interface EditSitePartPageProps<Input, State, Output extends object> {
    title: ReactNode;
    block: BlockInterface<Input, State, Output>;
    /** Path of the preview in the site, after `block-preview/<language>/` */
    previewPath: string;
    /** Requests `id`, `content` and `updatedAt` with the alias `sitePart`, like `mutation` */
    query: DocumentNode;
    mutation: DocumentNode;
}

/** Page to edit blocks that the site shows on every page, such as the header. */
export function EditSitePartPage<Input, State, Output extends object>(props: EditSitePartPageProps<Input, State, Output>) {
    const { title, query } = props;
    const match = useRouteMatch();
    const { data, error, refetch } = useQuery<SitePartQuery<Input>>(query, {
        // The form takes over the data only once, so it must not come from the cache
        fetchPolicy: "network-only",
        context: LocalErrorScopeApolloContext,
    });

    return (
        <Stack topLevelTitle={title}>
            <SaveBoundary subRoutePath={match.url}>
                <PageHeader isTopLevel title={title} actions={<SaveBoundarySaveButton />} />
                <MainContent disablePaddingBottom>
                    {data ? (
                        <SitePartEditor {...props} sitePart={data.sitePart} onReload={async () => (await refetch()).data.sitePart} />
                    ) : (
                        <CenteredContent>{error ? <QueryError error={error} onRetry={() => refetch()} /> : <Loading />}</CenteredContent>
                    )}
                </MainContent>
            </SaveBoundary>
        </Stack>
    );
}

interface SitePartEditorProps<Input, State, Output extends object> extends EditSitePartPageProps<Input, State, Output> {
    sitePart: SitePart<Input> | null;
    onReload: () => Promise<SitePart<Input> | null>;
}

function SitePartEditor<Input, State, Output extends object>({
    title,
    block,
    previewPath,
    query,
    mutation,
    sitePart,
    onReload,
}: SitePartEditorProps<Input, State, Output>) {
    const client = useApolloClient();
    const match = useRouteMatch();
    const { scope } = useContentScope();
    const siteConfig = useSiteConfig({ scope });
    const previewApi = useBlockPreview();
    const blockContext = useBlockContext();

    const createState = (part: SitePart<Input> | null) => (part ? block.input2State(part.content) : block.defaultValues());
    const [saved, setSaved] = useState(() => ({ state: createState(sitePart), updatedAt: sitePart?.updatedAt }));
    const [state, setState] = useState(saved.state);
    const hasChanges = !isEqual(block.state2Output(saved.state), block.state2Output(state));

    const reload = async () => {
        const latestSitePart = await onReload();
        const latestState = createState(latestSitePart);
        setState(latestState);
        setSaved({ state: latestState, updatedAt: latestSitePart?.updatedAt });
    };

    const saveConflict = useSaveConflict({
        checkConflict: async () => {
            const { data } = await client.query<SitePartQuery<Input>>({
                query,
                fetchPolicy: "no-cache",
                context: LocalErrorScopeApolloContext,
            });
            const wasCreatedMeanwhile = !saved.updatedAt && data.sitePart !== null;
            return wasCreatedMeanwhile || resolveHasSaveConflict(saved.updatedAt, data.sitePart?.updatedAt);
        },
        hasChanges: () => hasChanges,
        loadLatestVersion: reload,
        onDiscardButtonPressed: reload,
    });

    const save = async () => {
        if (!(await block.isValid(state)) || (await saveConflict.checkForConflicts())) {
            return false;
        }
        const { data } = await client.mutate<SitePartMutation<Input>, SitePartMutationVariables<Output>>({
            mutation,
            variables: { input: { content: block.state2Output(state) }, lastUpdatedAt: saved.updatedAt },
        });
        setSaved({ state, updatedAt: data?.sitePart.updatedAt });
        return true;
    };

    const previewUrl = `${siteConfig.blockPreviewBaseUrl}/${previewPath}`;

    return (
        <>
            <Savable hasChanges={hasChanges} doSave={save} doReset={() => setState(saved.state)} />
            <IFrameBridgeProvider key={previewUrl}>
                <SplitPreview
                    url={previewUrl}
                    previewState={block.createPreviewState(state, {
                        ...blockContext,
                        parentUrl: match.url,
                        showVisibleOnly: previewApi.showOnlyVisible,
                    })}
                    previewApi={previewApi}
                >
                    <BlockAdminComponentRoot title={title}>
                        <block.AdminComponent state={state} updateState={setState} />
                    </BlockAdminComponentRoot>
                </SplitPreview>
            </IFrameBridgeProvider>
            {saveConflict.dialogs}
        </>
    );
}
