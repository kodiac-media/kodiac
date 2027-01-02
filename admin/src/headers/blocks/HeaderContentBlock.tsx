import { createBlocksBlock } from "@dextinity/cms-admin";
import { CallToActionListBlock } from "@src/common/blocks/CallToActionListBlock";
import { LinkListBlock } from "@src/common/blocks/LinkListBlock";
import { RichTextBlock } from "@src/common/blocks/RichTextBlock";

import { LogoBlock } from "./LogoBlock";
import { MenuBlock } from "./MenuBlock";

export const HeaderContentBlock = createBlocksBlock({
    name: "HeaderContent",
    supportedBlocks: {
        logo: LogoBlock,
        menu: MenuBlock,
        richtext: RichTextBlock,
        callToActionList: CallToActionListBlock,
        linkList: LinkListBlock,
    },
});
