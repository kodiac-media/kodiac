import { createBlocksBlock, DamImageBlock } from "@dextinity/cms-api";
import { CallToActionListBlock } from "@src/common/blocks/call-to-action-list.block";
import { LinkListBlock } from "@src/common/blocks/link-list.block";
import { RichTextBlock } from "@src/common/blocks/rich-text.block";

import { MenuBlock } from "./menu.block";

export const HeaderContentBlock = createBlocksBlock(
    {
        supportedBlocks: {
            logo: DamImageBlock,
            menu: MenuBlock,
            richtext: RichTextBlock,
            callToActionList: CallToActionListBlock,
            linkList: LinkListBlock,
        },
    },
    "HeaderContent",
);
