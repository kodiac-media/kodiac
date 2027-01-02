import { BlockCategory, createListBlock } from "@dextinity/cms-admin";
import { FormattedMessage } from "react-intl";

import { TextLinkBlock } from "./TextLinkBlock";

export const LinkListBlock = createListBlock(
    {
        name: "LinkList",
        displayName: <FormattedMessage id="linkListBlock.displayName" defaultMessage="Link list" />,
        block: TextLinkBlock,
        itemName: <FormattedMessage id="linkListBlock.itemName" defaultMessage="link" />,
        itemsName: <FormattedMessage id="linkListBlock.itemsName" defaultMessage="links" />,
    },
    (block) => {
        block.category = BlockCategory.Navigation;
        return block;
    },
);
