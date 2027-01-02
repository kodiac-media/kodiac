import { SelectField } from "@dextinity/admin";
import { BlockCategory, BlocksFinalForm, createCompositeBlock, createCompositeBlockField } from "@dextinity/cms-admin";
import type { CallToActionBlockData } from "@src/blocks.generated";
import { createTranslatableEnum } from "@src/common/enums/createTranslatableEnum";
import { defineMessage, FormattedMessage } from "react-intl";

import { BlockSection } from "./BlockSection";
import { TextLinkBlock } from "./TextLinkBlock";

type Variant = CallToActionBlockData["variant"];

const { options: variantOptions } = createTranslatableEnum<Variant>({
    contained: defineMessage({ id: "callToActionBlock.variant.contained", defaultMessage: "Filled" }),
    outlined: defineMessage({ id: "callToActionBlock.variant.outlined", defaultMessage: "Outlined" }),
    text: defineMessage({ id: "callToActionBlock.variant.text", defaultMessage: "Text" }),
});

export const CallToActionBlock = createCompositeBlock(
    {
        name: "CallToAction",
        displayName: <FormattedMessage id="callToActionBlock.displayName" defaultMessage="Button" />,
        category: BlockCategory.Navigation,
        blocks: {
            textLink: { block: TextLinkBlock },
            variant: {
                block: createCompositeBlockField<Variant>({
                    defaultValue: "contained",
                    AdminComponent: ({ state, updateState }) => (
                        <BlockSection title={<FormattedMessage id="callToActionBlock.appearance" defaultMessage="Appearance" />}>
                            <BlocksFinalForm<{ variant: Variant }>
                                initialValues={{ variant: state }}
                                onSubmit={({ variant }) => updateState(variant)}
                            >
                                <SelectField
                                    name="variant"
                                    required
                                    fullWidth
                                    variant="horizontal"
                                    label={<FormattedMessage id="callToActionBlock.variant" defaultMessage="Style" />}
                                    options={variantOptions}
                                />
                            </BlocksFinalForm>
                        </BlockSection>
                    ),
                }),
            },
        },
    },
    (block) => {
        block.previewContent = ({ textLink }, context) => TextLinkBlock.previewContent(textLink, context);
        return block;
    },
);
