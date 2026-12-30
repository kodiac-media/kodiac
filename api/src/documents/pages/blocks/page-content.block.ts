import { AnchorBlock, createBlocksBlock } from "@dextinity/cms-api";
import { HeadingBlock } from "@src/common/blocks/heading.block";
import { RichTextBlock } from "@src/common/blocks/rich-text.block";
import { SpaceBlock } from "@src/common/blocks/space.block";
import { StandaloneMediaBlock } from "@src/common/blocks/standalone-media.block";

export const PageContentBlock = createBlocksBlock(
    {
        supportedBlocks: {
            anchor: AnchorBlock,
            heading: HeadingBlock,
            media: StandaloneMediaBlock,
            richtext: RichTextBlock,
            space: SpaceBlock,
        },
    },
    "PageContent",
);
