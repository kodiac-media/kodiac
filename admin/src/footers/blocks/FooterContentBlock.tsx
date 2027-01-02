import { createBlocksBlock } from "@dextinity/cms-admin";
import { CallToActionListBlock } from "@src/common/blocks/CallToActionListBlock";
import { LinkListBlock } from "@src/common/blocks/LinkListBlock";
import { RichTextBlock } from "@src/common/blocks/RichTextBlock";
import { SpaceBlock } from "@src/common/blocks/SpaceBlock";

export const FooterContentBlock = createBlocksBlock({
    name: "FooterContent",
    supportedBlocks: {
        richtext: RichTextBlock,
        callToActionList: CallToActionListBlock,
        linkList: LinkListBlock,
        space: SpaceBlock,
    },
});
