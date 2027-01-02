import {
    type BlockLoader,
    type BlockLoaderDependencies,
    recursivelyLoadBlockData as dextinityRecursivelyLoadBlockData,
} from "@dextinity/site-nextjs";
import { loadMediaBar } from "@src/documents/pages/blocks/MediaBarBlock.loader";
import { loadTitleGrid } from "@src/documents/pages/blocks/TitleGridBlock.loader";
import { loadTitleRow } from "@src/documents/pages/blocks/TitleRowBlock.loader";
import { loadMenu } from "@src/layout/header/blocks/MenuBlock.loader";

interface Options extends BlockLoaderDependencies {
    blockType: string;
    blockData: unknown;
    /** Language of the page, for the texts of the titles */
    language: string;
}

//small wrapper for @dextinity/site-nextjs recursivelyLoadBlockData that injects blockMeta from block-meta.json
export async function recursivelyLoadBlockData({ language, ...options }: Options) {
    const blocksMeta = await import("../../block-meta.json"); //dynamic import to avoid this json in client bundle
    const loaders: Record<string, BlockLoader> = {
        Menu: loadMenu,
        MediaBar: (loaderOptions) => loadMediaBar(loaderOptions, language),
        TitleGrid: (loaderOptions) => loadTitleGrid(loaderOptions, language),
        TitleRow: (loaderOptions) => loadTitleRow(loaderOptions, language),
    };
    return dextinityRecursivelyLoadBlockData({ ...options, blocksMeta: blocksMeta.default, loaders });
}
