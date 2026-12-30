import type { GQLPageTreeNodeScopeInput } from "@src/graphql.generated";
import type { Metadata, ResolvingMetadata } from "next";
import type { ComponentType } from "react";

import { Link } from "./links/Link";
import { generateMetadata as generateMetadataPage, Page } from "./pages/Page";

export interface DocumentProps {
    pageTreeNodeId: string;
    scope: GQLPageTreeNodeScopeInput;
    language: string;
}

type DocumentType = {
    component: ComponentType<DocumentProps>;
    generateMetadata?: (props: DocumentProps, parent: ResolvingMetadata) => Promise<Metadata>;
};

export const documentTypes: Record<string, DocumentType> = {
    Page: {
        component: Page,
        generateMetadata: generateMetadataPage,
    },
    Link: {
        component: Link,
    },
};
