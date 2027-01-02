import { AnchorBlock, createBlocksBlock } from "@dextinity/cms-admin";
import { HeadingBlock } from "@src/common/blocks/HeadingBlock";
import { RichTextBlock } from "@src/common/blocks/RichTextBlock";
import { SpaceBlock } from "@src/common/blocks/SpaceBlock";

import { MediaBarBlock } from "./MediaBarBlock";
import { TitleGridBlock } from "./TitleGridBlock";
import { TitleRowBlock } from "./TitleRowBlock";

export const PageContentBlock = createBlocksBlock({
    name: "PageContent",
    supportedBlocks: {
        mediaBar: MediaBarBlock,
        titleRow: TitleRowBlock,
        titleGrid: TitleGridBlock,
        anchor: AnchorBlock,
        heading: HeadingBlock,
        richtext: RichTextBlock,
        space: SpaceBlock,
    },
});
