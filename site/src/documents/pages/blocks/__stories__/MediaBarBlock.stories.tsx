import { MediaBarBlock } from "@src/documents/pages/blocks/MediaBarBlock";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";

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
