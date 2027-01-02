"use client";
import { ListBlock, type PropsWithData, withPreview } from "@dextinity/site-nextjs";
import type { LinkListBlockData } from "@src/blocks.generated";

import styles from "./LinkListBlock.module.scss";
import { TextLinkBlock } from "./TextLinkBlock";

export const LinkListBlock = withPreview(
    ({ data }: PropsWithData<LinkListBlockData>) => (
        <div className={styles.root}>
            <ListBlock data={data} block={(block) => <TextLinkBlock data={block} className={styles.link} />} />
        </div>
    ),
    { label: "Link list" },
);
