"use client";
import { ListBlock, type PropsWithData, withPreview } from "@dextinity/site-nextjs";
import type { CallToActionListBlockData } from "@src/blocks.generated";

import { CallToActionBlock } from "./CallToActionBlock";
import styles from "./CallToActionListBlock.module.scss";

export const CallToActionListBlock = withPreview(
    ({ data }: PropsWithData<CallToActionListBlockData>) => (
        <div className={styles.root}>
            <ListBlock data={data} block={(block) => <CallToActionBlock data={block} />} />
        </div>
    ),
    { label: "Buttons" },
);
