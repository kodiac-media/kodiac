import { TitleRowBlock } from "@src/documents/pages/blocks/TitleRowBlock";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";

type TitleRowBlockData = Parameters<typeof TitleRowBlock>[0]["data"];

const createTitle = (name: string): TitleRowBlockData["loaded"]["titles"][number] => ({
    id: name,
    type: "series",
    name,
    year: 2025,
    genres: ["adventure", "drama"],
    mainRating: { source: "imdb", value: 7.9, scale: 10 },
    ratingsProvider: { name: "MDBList" },
    posterSmall: null,
    posterLarge: null,
});

const data: TitleRowBlockData = {
    content: "titles",
    selection: { source: "newest", titleIds: [], count: 20 },
    showRanks: false,
    loaded: {
        titles: Array.from({ length: 12 }, (_, index) => createTitle(`The Lighthouse at the End of the Map ${index + 1}`)),
        upcomingEpisodes: [],
    },
};

const meta: Meta<typeof TitleRowBlock> = {
    title: "Blocks/Pages/TitleRowBlock",
    component: TitleRowBlock,
};
export default meta;

type Story = StoryObj<typeof TitleRowBlock>;

export const Default: Story = { args: { data } };

export const Ranks: Story = { args: { data: { ...data, showRanks: true, selection: { ...data.selection, source: "bestRated", count: 10 } } } };

export const OwnHeading: Story = { args: { data: { ...data, headingEn: "For a rainy evening", headingDe: "Für einen Regenabend" } } };
