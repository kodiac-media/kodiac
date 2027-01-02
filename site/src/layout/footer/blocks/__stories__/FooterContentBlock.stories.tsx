import type { CallToActionListBlockData, FooterContentBlockData, LinkListBlockData } from "@src/blocks.generated";
import { FooterContentBlock } from "@src/layout/footer/blocks/FooterContentBlock";
import { createBlocksItems, createExternalLink, createInternalLink } from "@src/storybook/blockFixtures";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, within } from "storybook/test";

const linkList: LinkListBlockData = {
    blocks: [
        { key: "about", visible: true, props: { link: createInternalLink(), textDe: "Über uns", textEn: "About this site" } },
        { key: "help", visible: true, props: { link: createExternalLink(), textDe: "Hilfe", textEn: "" } },
    ],
};

const callToActionList: CallToActionListBlockData = {
    blocks: [
        {
            key: "button",
            visible: true,
            props: { textLink: { link: createInternalLink(), textDe: "Jetzt ansehen", textEn: "Watch now" }, variant: "contained" },
        },
    ],
};

function createFooter(...blocks: Array<{ type: string; props: unknown }>) {
    return { blocks: createBlocksItems(blocks) } as FooterContentBlockData;
}

const meta: Meta<typeof FooterContentBlock> = {
    title: "Layout/FooterContentBlock",
    component: FooterContentBlock,
    parameters: {
        layout: "fullscreen",
        nextjs: { appDirectory: true },
    },
    args: {
        data: createFooter({ type: "linkList", props: linkList }, { type: "callToActionList", props: callToActionList }),
    },
};

export default meta;
type Story = StoryObj<typeof FooterContentBlock>;

export const Desktop: Story = {
    globals: { viewport: { value: "desktop" } },
    play: async ({ canvasElement }) => {
        const footer = within(within(canvasElement).getByRole("contentinfo"));

        await expect(footer.getByRole("link", { name: "About this site" })).toHaveAttribute("href", "/en/about-us");
        await expect(footer.getByRole("link", { name: "Watch now" })).toBeVisible();
    },
};

export const Mobile: Story = {
    globals: { viewport: { value: "mobile1" } },
};

export const SpaceStartsNewRow: Story = {
    args: {
        data: createFooter(
            { type: "callToActionList", props: callToActionList },
            { type: "space", props: { spacing: "s500" } },
            { type: "linkList", props: linkList },
        ),
    },
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        const button = canvas.getByRole("link", { name: "Watch now" }).getBoundingClientRect();
        const link = canvas.getByRole("link", { name: "About this site" }).getBoundingClientRect();

        await expect(link.top).toBeGreaterThan(button.bottom);
    },
};

export const WithoutBlocks: Story = {
    args: { data: createFooter() },
    play: async ({ canvasElement }) => {
        await expect(within(canvasElement).queryByRole("contentinfo")).not.toBeInTheDocument();
    },
};
