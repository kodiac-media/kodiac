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
import { type ComponentType, type CSSProperties, type RefObject, useEffect, useRef, useState } from "react";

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
        <div className={clsx(styles.action, styles.search)}>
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

// Above and below the blocks while scrolling
const COMPACT_PADDING = 16;

/** While the page is scrolled, returns how much of the space above the blocks moves out of the window, otherwise `undefined`. */
function useCompactInset(contentRef: RefObject<HTMLElement | null>, isEnabled: boolean) {
    const [inset, setInset] = useState<number>();

    useEffect(() => {
        if (!isEnabled) {
            setInset(undefined);
            return;
        }
        // Measured, because a header with several rows has less space
        const measure = () => {
            const content = contentRef.current;
            if (!content) {
                return 0;
            }
            const { top } = content.getBoundingClientRect();
            const blockTops = Array.from(content.children, (block) => block.getBoundingClientRect())
                .filter(({ height }) => height > 0)
                .map((rect) => rect.top - top);
            return blockTops.length > 0 ? Math.max(0, Math.round(Math.min(...blockTops)) - COMPACT_PADDING) : 0;
        };
        const update = () => setInset(window.scrollY > 8 ? measure() : undefined);

        update(); // The browser restores the position after a reload
        window.addEventListener("scroll", update, { passive: true });
        window.addEventListener("resize", update);
        return () => {
            window.removeEventListener("scroll", update);
            window.removeEventListener("resize", update);
        };
    }, [contentRef, isEnabled]);

    return inset;
}

/** On top of an image, it needs to be a sibling of `<main>` that comes before it. */
export const HeaderContentBlock = ({ data: { overlaysImage, isSticky, blocks } }: PropsWithData<HeaderContentBlockData>) => {
    const contentRef = useRef<HTMLDivElement>(null);
    const compactInset = useCompactInset(contentRef, isSticky ?? false);

    if (blocks.blocks.length === 0) {
        return null;
    }

    const mobileSwitches = blocks.blocks.flatMap(({ key, type, visible }) => {
        const MobileSwitch = visible && mobileSwitchComponents[type];
        return MobileSwitch ? [<MobileSwitch key={key} />] : [];
    });

    return (
        <header
            className={clsx(overlaysImage && styles.overlaysImage, isSticky && styles.sticky, compactInset !== undefined && styles.scrolled)}
            style={compactInset !== undefined ? ({ "--header-inset": `${compactInset}px` } as CSSProperties) : undefined}
        >
            <PageLayout grid>
                <div ref={contentRef} className={styles.content}>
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
