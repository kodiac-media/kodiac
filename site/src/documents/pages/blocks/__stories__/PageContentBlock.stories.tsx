import type { PageContentBlockData } from "@src/blocks.generated";
import { PageContentBlock } from "@src/documents/pages/blocks/PageContentBlock";
import {
    createBlocksItems,
    createHeading,
    createImageMedia,
    createParagraph,
    createRichText,
    createSpace,
    loremIpsum,
} from "@src/storybook/blockFixtures";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";

const meta: Meta<typeof PageContentBlock> = {
    title: "Blocks/Pages/PageContentBlock",
    component: PageContentBlock,
    parameters: {
        layout: "fullscreen",
        docs: {
            description: {
                component: "The content of a page, composed of the blocks an editor can add to it.",
            },
        },
    },
    args: {
        data: {
            blocks: createBlocksItems<PageContentBlockData["blocks"][number]["props"]>([
                { type: "heading", props: createHeading({ headline: "Page headline", level: 1 }) },
                {
                    type: "richtext",
                    props: createRichText(createParagraph(loremIpsum), createParagraph(loremIpsum)),
                },
                { type: "space", props: createSpace("d200") },
                { type: "media", props: { media: createImageMedia({ seed: "page-media" }), aspectRatio: "16x9" } },
            ]),
        },
    },
};

export default meta;
type Story = StoryObj<typeof PageContentBlock>;

export const Default: Story = {};
