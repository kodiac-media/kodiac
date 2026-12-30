import { createOneOfBlock, DamImageBlock, DamVideoBlock } from "@dextinity/cms-api";

export const MediaBlock = createOneOfBlock(
    {
        supportedBlocks: {
            image: DamImageBlock,
            damVideo: DamVideoBlock,
        },
    },
    "Media",
);
