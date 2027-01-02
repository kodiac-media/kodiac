import { BlockCategory, createCompositeBlock, createCompositeBlockSelectField } from "@dextinity/cms-admin";
import type { CallToActionBlockData } from "@src/blocks.generated";
import { FormattedMessage } from "react-intl";

import { TextLinkBlock } from "./TextLinkBlock";

export const CallToActionBlock = createCompositeBlock(
    {
        name: "CallToAction",
        displayName: <FormattedMessage id="callToActionBlock.displayName" defaultMessage="Button" />,
        category: BlockCategory.Navigation,
        blocks: {
            textLink: { block: TextLinkBlock },
            variant: {
                block: createCompositeBlockSelectField<CallToActionBlockData["variant"]>({
                    label: <FormattedMessage id="callToActionBlock.variant" defaultMessage="Appearance" />,
                    defaultValue: "contained",
                    options: [
                        { value: "contained", label: <FormattedMessage id="callToActionBlock.variant.contained" defaultMessage="Filled" /> },
                        { value: "outlined", label: <FormattedMessage id="callToActionBlock.variant.outlined" defaultMessage="Outlined" /> },
                        { value: "text", label: <FormattedMessage id="callToActionBlock.variant.text" defaultMessage="Text" /> },
                    ],
                    required: true,
                    fullWidth: true,
                }),
            },
        },
    },
    (block) => {
        block.previewContent = ({ textLink }, context) => TextLinkBlock.previewContent(textLink, context);
        return block;
    },
);
