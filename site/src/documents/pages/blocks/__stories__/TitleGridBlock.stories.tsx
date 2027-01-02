import { TitleGridBlock } from "@src/documents/pages/blocks/TitleGridBlock";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";

type TitleGridBlockData = Parameters<typeof TitleGridBlock>[0]["data"];

const titles: TitleGridBlockData["loaded"]["titles"] = Array.from({ length: 18 }, (_, index) => ({
    id: String(index),
    type: "series",
    name: `The Lighthouse at the End of the Map ${index + 1}`,
    year: 2025,
    genres: ["adventure", "drama"],
    mainRating: { source: "imdb", value: 7.9, scale: 10 },
    ratingsProvider: { name: "MDBList" },
    posterSmall: null,
    posterLarge: null,
}));

const data: TitleGridBlockData = {
    sorting: "name",
    card: { showRating: true, showGenres: true, showBookmark: true, showProgress: true, showName: true, showYear: true },
    headingEn: "All series",
    headingDe: "Alle Serien",
    loaded: { titles, totalCount: titles.length, variables: {} },
};

const meta: Meta<typeof TitleGridBlock> = {
    title: "Blocks/Pages/TitleGridBlock",
    component: TitleGridBlock,
};
export default meta;

type Story = StoryObj<typeof TitleGridBlock>;

export const Default: Story = { args: { data } };

export const WithoutHeading: Story = { args: { data: { ...data, headingEn: undefined, headingDe: undefined } } };

export const Empty: Story = { args: { data: { ...data, loaded: { ...data.loaded, titles: [], totalCount: 0 } } } };

export const OnlyPosters: Story = {
    args: {
        data: {
            ...data,
            card: { showRating: false, showGenres: false, showBookmark: false, showProgress: false, showName: false, showYear: false },
        },
    },
};
