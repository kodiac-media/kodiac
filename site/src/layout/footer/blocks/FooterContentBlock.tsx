"use client";
import { BlocksBlock, type PropsWithData, type SupportedBlocks } from "@dextinity/site-nextjs";
import type { FooterContentBlockData } from "@src/blocks.generated";
import { CallToActionListBlock } from "@src/common/blocks/CallToActionListBlock";
import { LinkListBlock } from "@src/common/blocks/LinkListBlock";
import { RichTextBlock } from "@src/common/blocks/RichTextBlock";
import { SpaceBlock } from "@src/common/blocks/SpaceBlock";
import { PageLayout } from "@src/layout/PageLayout";

import styles from "./FooterContentBlock.module.scss";

const supportedBlocks: SupportedBlocks = {
    richtext: (props) => (
        <div>
            <RichTextBlock data={props} disableLastBottomSpacing />
        </div>
    ),
    callToActionList: (props) => <CallToActionListBlock data={props} />,
    linkList: (props) => <LinkListBlock data={props} />,
    space: (props) => (
        <div className={styles.space}>
            <SpaceBlock data={props} />
        </div>
    ),
};

export const FooterContentBlock = ({ data }: PropsWithData<FooterContentBlockData>) => {
    if (data.blocks.length === 0) {
        return null;
    }

    return (
        <footer className={styles.root}>
            <PageLayout grid>
                <div className={styles.content}>
                    <BlocksBlock data={data} supportedBlocks={supportedBlocks} />
                </div>
            </PageLayout>
        </footer>
    );
};
