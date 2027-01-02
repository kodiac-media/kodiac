"use client";
import { BlocksBlock, type PropsWithData, type SupportedBlocks } from "@dextinity/site-nextjs";
import type { HeaderContentBlockData } from "@src/blocks.generated";
import { CallToActionListBlock } from "@src/common/blocks/CallToActionListBlock";
import { LinkListBlock } from "@src/common/blocks/LinkListBlock";
import { RichTextBlock } from "@src/common/blocks/RichTextBlock";
import { MobileLanguageSwitch } from "@src/layout/header/MobileLanguageSwitch";
import { MobileThemeSwitch } from "@src/layout/header/MobileThemeSwitch";
import { PageLayout } from "@src/layout/PageLayout";
import clsx from "clsx";
import type { ComponentType } from "react";

import styles from "./HeaderContentBlock.module.scss";
import { LanguageSwitchBlock } from "./LanguageSwitchBlock";
import { LogoBlock } from "./LogoBlock";
import { MenuBlock } from "./MenuBlock";
import { SearchBlock } from "./SearchBlock";
import { ThemeSwitchBlock } from "./ThemeSwitchBlock";

const supportedBlocks: SupportedBlocks = {
    logo: (props) => <LogoBlock data={props} />,
    richtext: (props) => (
        <div>
            <RichTextBlock data={props} disableLastBottomSpacing />
        </div>
    ),
    callToActionList: (props) => <CallToActionListBlock data={props} />,
    linkList: (props) => <LinkListBlock data={props} />,
    languageSwitch: (props) => (
        <div className={clsx(styles.action, styles.switch)}>
            <LanguageSwitchBlock data={props} />
        </div>
    ),
    search: (props) => (
        <div className={styles.action}>
            <SearchBlock data={props} />
        </div>
    ),
    themeSwitch: (props) => (
        <div className={clsx(styles.action, styles.switch)}>
            <ThemeSwitchBlock data={props} />
        </div>
    ),
};

// On phones, the menu contains them, because the header would need a second row
const mobileSwitchComponents: Record<string, ComponentType | undefined> = {
    languageSwitch: MobileLanguageSwitch,
    themeSwitch: MobileThemeSwitch,
};

/** On top of an image, it needs to be a sibling of `<main>` that comes before it. */
export const HeaderContentBlock = ({ data: { overlaysImage, blocks } }: PropsWithData<HeaderContentBlockData>) => {
    if (blocks.blocks.length === 0) {
        return null;
    }

    const mobileSwitches = blocks.blocks.flatMap(({ key, type, visible }) => {
        const MobileSwitch = visible && mobileSwitchComponents[type];
        return MobileSwitch ? [<MobileSwitch key={key} />] : [];
    });

    return (
        <header className={clsx(overlaysImage && styles.overlaysImage)}>
            <PageLayout grid>
                <div className={styles.content}>
                    <BlocksBlock
                        data={blocks}
                        supportedBlocks={{
                            ...supportedBlocks,
                            menu: (props) => (
                                <div className={styles.menu}>
                                    <MenuBlock data={props} mobileSwitches={mobileSwitches.length > 0 && mobileSwitches} />
                                </div>
                            ),
                        }}
                    />
                </div>
            </PageLayout>
        </header>
    );
};
