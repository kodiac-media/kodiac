"use client";
import { BlocksBlock, type PropsWithData, type SupportedBlocks } from "@dextinity/site-nextjs";
import type { HeaderContentBlockData } from "@src/blocks.generated";
import { CallToActionListBlock } from "@src/common/blocks/CallToActionListBlock";
import { LinkListBlock } from "@src/common/blocks/LinkListBlock";
import { RichTextBlock } from "@src/common/blocks/RichTextBlock";
import { PageLayout } from "@src/layout/PageLayout";
import clsx from "clsx";

import styles from "./HeaderContentBlock.module.scss";
import { LanguageSwitchBlock } from "./LanguageSwitchBlock";
import { LogoBlock } from "./LogoBlock";
import { MenuBlock } from "./MenuBlock";
import { ThemeSwitchBlock } from "./ThemeSwitchBlock";

const supportedBlocks: SupportedBlocks = {
    logo: (props) => <LogoBlock data={props} />,
    menu: (props) => (
        <div className={styles.menu}>
            <MenuBlock data={props} />
        </div>
    ),
    richtext: (props) => (
        <div>
            <RichTextBlock data={props} disableLastBottomSpacing />
        </div>
    ),
    callToActionList: (props) => <CallToActionListBlock data={props} />,
    linkList: (props) => <LinkListBlock data={props} />,
    languageSwitch: (props) => (
        <div className={styles.switch}>
            <LanguageSwitchBlock data={props} />
        </div>
    ),
    themeSwitch: (props) => (
        <div className={styles.switch}>
            <ThemeSwitchBlock data={props} />
        </div>
    ),
};

/** On top of an image, it needs to be a sibling of `<main>` that comes before it. */
export const HeaderContentBlock = ({ data: { overlaysImage, blocks } }: PropsWithData<HeaderContentBlockData>) => {
    if (blocks.blocks.length === 0) {
        return null;
    }

    return (
        <header className={clsx(overlaysImage && styles.overlaysImage)}>
            <PageLayout grid>
                <div className={styles.content}>
                    <BlocksBlock data={blocks} supportedBlocks={supportedBlocks} />
                </div>
            </PageLayout>
        </header>
    );
};
