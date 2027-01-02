import { Button } from "@src/common/components/Button";
import { Tooltip } from "@src/common/components/Tooltip";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";

const meta: Meta<typeof Tooltip> = {
    title: "Components/Tooltip",
    component: Tooltip,
    args: { text: "Add “The Lighthouse” to my list" },
    render: (args) => (
        <div style={{ display: "grid", placeItems: "center", minHeight: 200 }}>
            <Tooltip {...args}>
                <Button variant="outlined">Save</Button>
            </Tooltip>
        </div>
    ),
};

export default meta;
type Story = StoryObj<typeof Tooltip>;

export const Default: Story = {
    play: async ({ args, canvasElement }) => {
        const canvas = within(canvasElement);
        const button = canvas.getByRole("button", { name: "Save" });
        await expect(canvas.queryByText(args.text)).not.toBeInTheDocument();

        await userEvent.hover(button);
        await waitFor(() => expect(canvas.getByText(args.text)).toBeVisible());

        await userEvent.unhover(button);
        await expect(canvas.queryByText(args.text)).not.toBeInTheDocument();
    },
};

export const Keyboard: Story = {
    play: async ({ args, canvasElement }) => {
        const canvas = within(canvasElement);
        await userEvent.tab();
        await waitFor(() => expect(canvas.getByText(args.text)).toBeVisible());

        await userEvent.keyboard("{Escape}");
        await waitFor(() => expect(canvas.queryByText(args.text)).not.toBeInTheDocument());
    },
};

/** Opens below an element without enough space above it, and stays inside of the page. */
export const AtTheEdge: Story = {
    args: { text: "Reset the progress of “The Lighthouse at the End of the Map” and remove it from this row" },
    render: (args) => (
        <div style={{ position: "absolute", top: 0, left: 0 }}>
            <Tooltip {...args}>
                <Button variant="outlined">Save</Button>
            </Tooltip>
        </div>
    ),
    play: async ({ args, canvasElement }) => {
        const canvas = within(canvasElement);
        const button = canvas.getByRole("button", { name: "Save" });
        await userEvent.hover(button);
        const tooltip = await canvas.findByText(args.text);
        await expect(tooltip.offsetLeft).toBeGreaterThanOrEqual(0);
        await expect(tooltip.offsetTop).toBeGreaterThanOrEqual(button.getBoundingClientRect().bottom);
    },
};
