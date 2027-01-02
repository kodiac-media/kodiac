"use client";

import { createFetchInMemoryCache, useIFrameBridge } from "@dextinity/site-nextjs";
import type { HeaderContentBlockData } from "@src/blocks.generated";
import { HeaderContentBlock } from "@src/layout/header/blocks/HeaderContentBlock";
import { withBlockPreview } from "@src/util/blockPreview";
import { createGraphQLFetch } from "@src/util/graphQLClient";
import { recursivelyLoadBlockData } from "@src/util/recursivelyLoadBlockData";
import { useEffect, useState } from "react";
import { useIntl } from "react-intl";

import styles from "./page.module.scss";

const cachingFetch = createFetchInMemoryCache(fetch);

export default withBlockPreview(() => {
    const iFrameBridge = useIFrameBridge();
    const { locale } = useIntl();

    const [blockData, setBlockData] = useState<HeaderContentBlockData>();
    useEffect(() => {
        async function load() {
            if (!iFrameBridge.block) {
                setBlockData(undefined);
                return;
            }
            const graphQLFetch = createGraphQLFetch({ fetch: cachingFetch });

            const newData = await recursivelyLoadBlockData({
                blockType: "HeaderContent",
                blockData: iFrameBridge.block,
                graphQLFetch,
                fetch: cachingFetch,
                language: locale,
            });
            setBlockData(newData);
        }
        load();
    }, [iFrameBridge.block, locale]);

    return (
        blockData && (
            <>
                <HeaderContentBlock data={blockData} />
                {blockData.overlaysImage && (
                    <main>
                        <div data-has-image-at-top className={styles.image} />
                    </main>
                )}
            </>
        )
    );
});
