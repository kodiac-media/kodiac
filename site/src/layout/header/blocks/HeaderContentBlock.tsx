"use client";
import { BlocksBlock, type PropsWithData, type SupportedBlocks } from "@dextinity/site-nextjs";
import type { HeaderContentBlockData } from "@src/blocks.generated";
import { CallToActionListBlock } from "@src/common/blocks/CallToActionListBlock";
import { LinkListBlock } from "@src/common/blocks/LinkListBlock";
import { RichTextBlock } from "@src/common/blocks/RichTextBlock";
import { PageLayout } from "@src/layout/PageLayout";

import styles from "./HeaderContentBlock.module.scss";
import { LogoBlock } from "./LogoBlock";
import { MenuBlock } from "./MenuBlock";

const supportedBlocks: SupportedBlocks = {
    logo: (props) => <LogoBlock data={props} />,
    menu: (props) => <MenuBlock data={props} />,
    richtext: (props) => (
        <div>
            <RichTextBlock data={props} disableLastBottomSpacing />
        </div>
    ),
    callToActionList: (props) => <CallToActionListBlock data={props} />,
    linkList: (props) => <LinkListBlock data={props} />,
};

export const HeaderContentBlock = ({ data }: PropsWithData<HeaderContentBlockData>) => {
    if (data.blocks.length === 0) {
        return null;
    }

    return (
        <header>
            <PageLayout grid>
                <div className={styles.content}>
                    <BlocksBlock data={data} supportedBlocks={supportedBlocks} />
                </div>
            </PageLayout>
        </header>
    );
};
