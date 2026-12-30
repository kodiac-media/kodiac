import { AnchorBlock, createBlocksBlock } from "@dextinity/cms-admin";
import { HeadingBlock } from "@src/common/blocks/HeadingBlock";
import { RichTextBlock } from "@src/common/blocks/RichTextBlock";
import { SpaceBlock } from "@src/common/blocks/SpaceBlock";
import { StandaloneMediaBlock } from "@src/common/blocks/StandaloneMediaBlock";

export const PageContentBlock = createBlocksBlock({
    name: "PageContent",
    supportedBlocks: {
        anchor: AnchorBlock,
        heading: HeadingBlock,
        media: StandaloneMediaBlock,
        richtext: RichTextBlock,
        space: SpaceBlock,
    },
});
