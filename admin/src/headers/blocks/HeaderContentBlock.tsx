import { SwitchField } from "@dextinity/admin";
import { BlocksFinalForm, createBlocksBlock, createCompositeBlock, createCompositeBlockField } from "@dextinity/cms-admin";
import { BlockSection } from "@src/common/blocks/BlockSection";
import { CallToActionListBlock } from "@src/common/blocks/CallToActionListBlock";
import { LinkListBlock } from "@src/common/blocks/LinkListBlock";
import { RichTextBlock } from "@src/common/blocks/RichTextBlock";
import { FormattedMessage } from "react-intl";

import { LanguageSwitchBlock } from "./LanguageSwitchBlock";
import { LogoBlock } from "./LogoBlock";
import { MenuBlock } from "./MenuBlock";
import { SearchBlock } from "./SearchBlock";
import { ThemeSwitchBlock } from "./ThemeSwitchBlock";

const HeaderBlocksBlock = createBlocksBlock({
    name: "HeaderBlocks",
    supportedBlocks: {
        logo: LogoBlock,
        menu: MenuBlock,
        richtext: RichTextBlock,
        callToActionList: CallToActionListBlock,
        linkList: LinkListBlock,
        languageSwitch: LanguageSwitchBlock,
        search: SearchBlock,
        themeSwitch: ThemeSwitchBlock,
    },
});

export const HeaderContentBlock = createCompositeBlock({
    name: "HeaderContent",
    displayName: <FormattedMessage id="menu.header" defaultMessage="Header" />,
    blocks: {
        overlaysImage: {
            hiddenInSubroute: true,
            block: createCompositeBlockField<boolean>({
                defaultValue: false,
                AdminComponent: ({ state, updateState }) => (
                    <BlockSection title={<FormattedMessage id="headerContentBlock.appearance" defaultMessage="Appearance" />}>
                        <BlocksFinalForm<{ overlaysImage: boolean }>
                            initialValues={{ overlaysImage: state }}
                            onSubmit={({ overlaysImage }) => updateState(overlaysImage)}
                        >
                            <SwitchField
                                name="overlaysImage"
                                fullWidth
                                variant="horizontal"
                                fieldLabel={<FormattedMessage id="headerContentBlock.position" defaultMessage="Position" />}
                                label={<FormattedMessage id="headerContentBlock.overlaysImage" defaultMessage="Place on top of the image" />}
                                helperText={
                                    <FormattedMessage
                                        id="headerContentBlock.overlaysImage.helperText"
                                        defaultMessage="Only on pages that start with a media bar"
                                    />
                                }
                            />
                        </BlocksFinalForm>
                    </BlockSection>
                ),
            }),
        },
        blocks: { block: HeaderBlocksBlock },
    },
});
