"use client";

import { createFetchInMemoryCache, useIFrameBridge } from "@dextinity/site-nextjs";
import type { PageContentBlockData } from "@src/blocks.generated";
import { PageContentBlock } from "@src/documents/pages/blocks/PageContentBlock";
import { withBlockPreview } from "@src/util/blockPreview";
import { createGraphQLFetch } from "@src/util/graphQLClient";
import { recursivelyLoadBlockData } from "@src/util/recursivelyLoadBlockData";
import { useEffect, useState } from "react";
import { useIntl } from "react-intl";

const cachingFetch = createFetchInMemoryCache(fetch);

export default withBlockPreview(() => {
    const iFrameBridge = useIFrameBridge();
    const { locale } = useIntl();

    const [blockData, setBlockData] = useState<PageContentBlockData>();
    useEffect(() => {
        async function load() {
            if (!iFrameBridge.block) {
                setBlockData(undefined);
                return;
            }
            const graphQLFetch = createGraphQLFetch({ fetch: cachingFetch });

            const newData = await recursivelyLoadBlockData({
                blockType: "PageContent",
                blockData: iFrameBridge.block,
                graphQLFetch,
                fetch: cachingFetch,
                language: locale,
            });
            setBlockData(newData);
        }
        load();
    }, [iFrameBridge.block, locale]);

    return <div>{blockData && <PageContentBlock data={blockData} />}</div>;
});
