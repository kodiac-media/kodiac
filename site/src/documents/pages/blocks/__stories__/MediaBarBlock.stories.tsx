import { MediaBarBlock } from "@src/documents/pages/blocks/MediaBarBlock";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import type { CSSProperties } from "react";
import { expect, userEvent, waitFor } from "storybook/test";

type MediaBarBlockData = Parameters<typeof MediaBarBlock>[0]["data"];

const createTitle = (name: string, values?: Partial<MediaBarBlockData["loaded"][number]>): MediaBarBlockData["loaded"][number] => ({
    id: name,
    type: "movie",
    name,
    overview: "Two cartographers follow the trail of an expedition that never set out.",
    year: 2025,
    runtimeMinutes: 124,
    genres: ["adventure", "drama"],
    badge: null,
    mainRating: { source: "imdb", value: 7.9, scale: 10 },
    ratingsProvider: { name: "MDBList" },
    seasons: [],
    logo: null,
    backdrop256: null,
    backdrop828: null,
    backdrop1200: null,
    backdrop1920: null,
    backdrop2560: null,
    poster64: null,
    poster256: null,
    poster384: null,
    poster640: null,
    ...values,
});

const data: MediaBarBlockData = {
    selection: { source: "newest", titleIds: [], count: 6 },
    changesAutomatically: true,
    secondsPerTitle: 8,
    showReason: true,
    showRating: true,
    showDetails: true,
    showOverview: true,
    showThumbnails: false,
    loaded: [
        createTitle("Sea of Embers", { badge: "recentlyAdded" }),
        createTitle("Neon Rain", { type: "series", seasons: [{ id: "season-1", number: 1 }] }),
        createTitle("The Exceptionally Long Night of the Brandstätter Family at the Edge of the Clearing"),
    ],
};

const meta: Meta<typeof MediaBarBlock> = {
    title: "Blocks/Pages/MediaBarBlock",
    component: MediaBarBlock,
    parameters: {
        layout: "fullscreen",
        docs: { description: { component: "Shows one title of the library at a time and changes between several." } },
    },
    args: { data },
};

export default meta;
type Story = StoryObj<typeof MediaBarBlock>;

export const Default: Story = {};

export const WithThumbnails: Story = { args: { data: { ...data, showThumbnails: true } } };

export const TextAtTop: Story = { args: { data: { ...data, textPosition: "top" } } };

export const TextInMiddle: Story = { args: { data: { ...data, textPosition: "middle" } } };

export const SingleTitle: Story = { args: { data: { ...data, loaded: data.loaded.slice(0, 1) } } };

const longOverview = "Two cartographers follow the trail of an expedition that never set out. ".repeat(6);

/** The height must not change with the title, even if the text of one is much higher than the others */
export const DifferentTextHeights: Story = {
    decorators: [
        // Less space than the text needs, as in a low window with the header above the image
        (Story) => (
            <div style={{ "--header-overlap": "120px", "--full-viewport-height": "600px" } as CSSProperties}>
                <Story />
            </div>
        ),
    ],
    args: {
        data: {
            ...data,
            changesAutomatically: false,
            showThumbnails: true,
            loaded: [
                createTitle("Short", { overview: null }),
                createTitle("The Exceptionally Long Night of the Brandstätter Family at the Edge of the Clearing", {
                    badge: "recentlyAdded",
                    overview: longOverview,
                }),
                createTitle("Logo", {
                    badge: "recentlyAdded",
                    overview: longOverview,
                    logo: { aspectRatio: 1, small: "/title-images/logo", medium: "/title-images/logo", large: "/title-images/logo" },
                }),
            ],
        },
    },
    play: async ({ canvas, canvasElement }) => {
        const section = canvasElement.querySelector("section");
        const height = section?.getBoundingClientRect().height;
        const thumbnails = canvasElement.querySelectorAll("li button");
        await expect(thumbnails).toHaveLength(3);
        for (const [index, name] of [
            [1, /Brandstätter/],
            [2, "Logo"],
            [0, "Short"],
        ] as const) {
            await userEvent.click(thumbnails[index]);
            await waitFor(() => expect(canvas.getByRole("heading", { name })).toBeVisible());
            await expect(section?.getBoundingClientRect().height).toBe(height);
        }
    },
};
