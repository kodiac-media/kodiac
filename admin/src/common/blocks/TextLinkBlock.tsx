import { BlockCategory, createCompositeBlock, createCompositeBlockTextField } from "@dextinity/cms-admin";
import { FormattedMessage } from "react-intl";

import { LinkBlock } from "./LinkBlock";

export const TextLinkBlock = createCompositeBlock(
    {
        name: "TextLink",
        displayName: <FormattedMessage id="textLinkBlock.displayName" defaultMessage="Link" />,
        category: BlockCategory.Navigation,
        blocks: {
            textDe: {
                block: createCompositeBlockTextField({
                    label: <FormattedMessage id="textLinkBlock.textDe" defaultMessage="Text in German" />,
                    fullWidth: true,
                }),
            },
            textEn: {
                block: createCompositeBlockTextField({
                    label: <FormattedMessage id="textLinkBlock.textEn" defaultMessage="Text in English" />,
                    helperText: (
                        <FormattedMessage
                            id="textLinkBlock.textFallback"
                            defaultMessage="If the text is missing in one language, the site shows the other one"
                        />
                    ),
                    fullWidth: true,
                }),
            },
            link: { block: LinkBlock },
        },
    },
    (block) => {
        block.previewContent = ({ textDe, textEn }) => [{ type: "text", content: [textDe, textEn].filter(Boolean).join(" / ") }];
        return block;
    },
);
