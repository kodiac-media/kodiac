import { AnchorBlock, createBlocksBlock } from "@dextinity/cms-api";
import { HeadingBlock } from "@src/common/blocks/heading.block";
import { RichTextBlock } from "@src/common/blocks/rich-text.block";
import { SpaceBlock } from "@src/common/blocks/space.block";
import { StandaloneMediaBlock } from "@src/common/blocks/standalone-media.block";

import { MediaBarBlock } from "./media-bar.block";
import { TitleRowBlock } from "./title-row.block";

export const PageContentBlock = createBlocksBlock(
    {
        supportedBlocks: {
            anchor: AnchorBlock,
            heading: HeadingBlock,
            media: StandaloneMediaBlock,
            mediaBar: MediaBarBlock,
            richtext: RichTextBlock,
            space: SpaceBlock,
            titleRow: TitleRowBlock,
        },
    },
    "PageContent",
);
