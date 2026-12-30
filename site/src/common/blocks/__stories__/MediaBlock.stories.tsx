import { MediaBlock } from "@src/common/blocks/MediaBlock";
import { createImageMedia, emptyMedia } from "@src/storybook/blockFixtures";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";

const meta: Meta<typeof MediaBlock> = {
    title: "Blocks/Common/MediaBlock",
    component: MediaBlock,
    args: {
        data: createImageMedia(),
        aspectRatio: "16x9",
    },
};

export default meta;
type Story = StoryObj<typeof MediaBlock>;

export const Image: Story = {};

export const Empty: Story = {
    args: { data: emptyMedia },
};
