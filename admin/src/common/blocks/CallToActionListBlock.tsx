import { BlockCategory, createListBlock } from "@dextinity/cms-admin";
import { FormattedMessage } from "react-intl";

import { CallToActionBlock } from "./CallToActionBlock";

export const CallToActionListBlock = createListBlock(
    {
        name: "CallToActionList",
        displayName: <FormattedMessage id="callToActionListBlock.displayName" defaultMessage="Buttons" />,
        block: CallToActionBlock,
        itemName: <FormattedMessage id="callToActionListBlock.itemName" defaultMessage="button" />,
        itemsName: <FormattedMessage id="callToActionListBlock.itemsName" defaultMessage="buttons" />,
    },
    (block) => {
        block.category = BlockCategory.Navigation;
        return block;
    },
);
