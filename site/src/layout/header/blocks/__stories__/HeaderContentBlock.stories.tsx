import type { CallToActionListBlockData, HeaderContentBlockData, LinkListBlockData } from "@src/blocks.generated";
import { HeaderContentBlock } from "@src/layout/header/blocks/HeaderContentBlock";
import type { GQLSearchResultFragment } from "@src/search/SearchResult.fragment.generated";
import { searchTitles } from "@src/search/searchTitles";
import { createBlocksItems, createExternalLink, createInternalLink } from "@src/storybook/blockFixtures";
import { navigationNodes } from "@src/storybook/pageTreeFixtures";
import { THEME_STORAGE_KEY } from "@src/util/theme";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, mocked, userEvent, waitFor, within } from "storybook/test";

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

const logo = { type: "logo", props: {} };
const languageSwitch = { type: "languageSwitch", props: {} };
const search = { type: "search", props: {} };
const themeSwitch = { type: "themeSwitch", props: {} };
const menu = { type: "menu", props: { loaded: navigationNodes } };

function createHeader(...blocks: Array<{ type: string; props: unknown }>) {
    return { overlaysImage: false, blocks: { blocks: createBlocksItems(blocks) } } as HeaderContentBlockData;
}

const meta: Meta<typeof HeaderContentBlock> = {
    title: "Layout/HeaderContentBlock",
    component: HeaderContentBlock,
    parameters: {
        layout: "fullscreen",
        nextjs: { appDirectory: true, navigation: { pathname: "/en/products" } },
    },
    args: {
        data: createHeader(logo, menu),
    },
};

export default meta;
type Story = StoryObj<typeof HeaderContentBlock>;

export const Desktop: Story = {
    globals: { viewport: { value: "desktop" } },
};

const nodesWithIcons = navigationNodes.map((node) => ({
    ...node,
    icon: ({ "/": "house", "/products": "film", "/about-us": "users" } as const)[node.path] ?? null,
    childNodes: node.childNodes.map((childNode) => ({ ...childNode, icon: "star" as const })),
}));

export const Icons: Story = {
    args: { data: createHeader(logo, { type: "menu", props: { loaded: nodesWithIcons } }, search, themeSwitch, languageSwitch) },
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        const [home] = canvas.getAllByRole("link", { name: "Home", hidden: true });
        const [blog] = canvas.getAllByRole("link", { name: "Blog", hidden: true });

        await expect(home.querySelector("use")).toHaveAttribute("href", "/assets/icons/menu/house.svg#root");
        await expect(blog.querySelector("use")).toBeNull();
    },
};

export const IconsMobile: Story = {
    ...Icons,
    globals: { viewport: { value: "mobile1" } },
};

export const Mobile: Story = {
    globals: { viewport: { value: "mobile1" } },
};

export const AllBlocks: Story = {
    args: {
        data: createHeader(logo, menu, { type: "linkList", props: linkList }, { type: "callToActionList", props: callToActionList }),
    },
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);

        await expect(canvas.getByRole("link", { name: "About this site" })).toHaveAttribute("href", "/en/about-us");
        // Has no English text
        await expect(canvas.getByRole("link", { name: "Hilfe" })).toBeVisible();
        await expect(canvas.getByRole("link", { name: "Watch now" })).toBeVisible();
    },
};

/** The header has no space for the switches next to the button of the menu. */
export const SwitchesInMobileMenu: Story = {
    globals: { viewport: { value: "mobile1" } },
    args: { data: createHeader(logo, menu, themeSwitch, languageSwitch) },
    beforeEach: () => () => {
        delete document.documentElement.dataset.theme;
        localStorage.removeItem(THEME_STORAGE_KEY);
    },
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        await expect(canvas.queryByRole("button", { name: "Switch to light theme" })).not.toBeInTheDocument();
        await expect(canvas.queryByRole("button", { name: "Language: English" })).not.toBeInTheDocument();

        await userEvent.click(canvas.getByRole("button", { name: "Menu" }));
        await expect(canvas.getByRole("link", { name: "Deutsch" })).toHaveAttribute("href", "/de/products");
        await userEvent.click(canvas.getByRole("button", { name: "Switch to light theme" }));
        await expect(await canvas.findByRole("button", { name: "Switch to dark theme" })).toBeVisible();
        await expect(document.documentElement.dataset.theme).toBe("light");
    },
};

export const LanguageSwitch: Story = {
    args: { data: createHeader(logo, menu, languageSwitch) },
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        const button = canvas.getByRole("button", { name: "Language: English" });

        await userEvent.click(button);
        await expect(canvas.getByRole("link", { name: "English" })).toHaveAttribute("aria-current", "true");
        await expect(canvas.getByRole("link", { name: "Deutsch" })).toHaveAttribute("href", "/de/products");

        await userEvent.keyboard("{Escape}");
        await expect(canvas.queryByRole("link", { name: "Deutsch" })).not.toBeInTheDocument();
        await expect(button).toHaveFocus();
    },
};

const createSearchResult = (name: string): GQLSearchResultFragment => ({
    id: name,
    type: "movie",
    name,
    year: 2008,
    genres: ["action", "crime"],
    runtimeMinutes: 152,
    overview: "A story that takes place at night.",
    logo: null,
    mainRating: { source: "imdb", value: 7.9, scale: 10 },
    ratingsProvider: null,
    posterSmall: null,
    posterLarge: null,
    backdrop384: null,
    backdrop828: null,
});

export const Search: Story = {
    args: { data: createHeader(logo, menu, search, languageSwitch) },
    beforeEach: () => {
        mocked(searchTitles).mockImplementation(async (value) => {
            const titles = (value === "dark" ? ["Dark", "The Dark Knight"] : ["Inception"]).map(createSearchResult);
            return { titles, totalCount: titles.length };
        });
    },
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        const button = canvas.getByRole("button", { name: "Search" });

        await userEvent.click(button);
        const field = canvas.getByRole("combobox");
        await expect(field).toHaveFocus();
        await expect(await canvas.findByRole("option", { name: /Inception/ })).toHaveAttribute("aria-selected", "true");

        await userEvent.keyboard("dark");
        const secondResult = await canvas.findByRole("option", { name: /The Dark Knight/ });
        await expect(secondResult).toHaveAttribute("href", "/en/title/The Dark Knight");
        await userEvent.keyboard("{ArrowDown}");
        await expect(secondResult).toHaveAttribute("aria-selected", "true");
        await expect(field).toHaveFocus();

        await userEvent.click(canvas.getByRole("button", { name: "Close search" }));
        await waitFor(() => expect(canvas.queryByRole("dialog")).not.toBeInTheDocument());
        await expect(button).toHaveFocus();

        await userEvent.keyboard("/");
        await expect(field).toHaveFocus();
        await expect(field).toHaveValue("");
    },
};

export const SearchWithManyResults: Story = {
    args: { data: createHeader(logo, menu, search) },
    beforeEach: () => {
        const titles = Array.from({ length: 18 }, (_, index) => createSearchResult(`Star ${index + 1}`));
        mocked(searchTitles).mockImplementation((value, _locale, offset = 0) =>
            value === "" && offset > 0
                ? new Promise(() => undefined)
                : Promise.resolve({ titles: offset === 0 ? titles.slice(0, 12) : titles.slice(offset), totalCount: titles.length }),
        );
    },
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        await userEvent.click(canvas.getByRole("button", { name: "Search" }));
        await canvas.findByRole("option", { name: /Star 12/ });
        const list = canvas.getByRole("listbox").parentElement as HTMLElement;

        // Is partly outside of the visible area, which must not make the list scroll
        const cutOffResult = canvas
            .getAllByRole("option")
            .find((option) => option.getBoundingClientRect().bottom > list.getBoundingClientRect().bottom);
        await userEvent.hover(cutOffResult as HTMLElement);
        await expect(cutOffResult).toHaveAttribute("aria-selected", "true");
        await expect(list.scrollTop).toBe(0);

        // The next page of the previous search is still loading, which must not block the one of the new search
        list.scrollTo({ top: list.scrollHeight });
        await waitFor(() => expect(searchTitles).toHaveBeenCalledWith("", "en", 12));
        await userEvent.keyboard("star");
        await waitFor(() => expect(list.scrollTop).toBe(0));
        list.scrollTo({ top: list.scrollHeight });
        await expect(await canvas.findByRole("option", { name: /Star 18/ }, { timeout: 5000 })).toBeInTheDocument();
        await expect(canvas.getAllByRole("option")).toHaveLength(18);
    },
};

export const ThemeSwitch: Story = {
    args: { data: createHeader(logo, menu, themeSwitch, languageSwitch) },
    beforeEach: () => () => {
        delete document.documentElement.dataset.theme;
        localStorage.removeItem(THEME_STORAGE_KEY);
    },
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);

        await userEvent.click(canvas.getByRole("button", { name: "Switch to light theme" }));
        const button = await canvas.findByRole("button", { name: "Switch to dark theme" });
        await expect(getComputedStyle(document.documentElement).colorScheme).toBe("light");
        await expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe("light");

        await userEvent.click(button);
        await waitFor(() => expect(getComputedStyle(document.documentElement).colorScheme).toBe("dark"));
        await expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe("dark");
    },
};

export const WithoutBlocks: Story = {
    args: { data: createHeader() },
    play: async ({ canvasElement }) => {
        await expect(within(canvasElement).queryByRole("banner")).not.toBeInTheDocument();
    },
};

const overlayData = { ...createHeader(logo, menu), overlaysImage: true };

export const OnTopOfImage: Story = {
    args: { data: overlayData },
    render: (args) => (
        <>
            <HeaderContentBlock {...args} />
            <main>
                <div data-has-image-at-top style={{ height: 400, backgroundColor: "#75757d" }} />
            </main>
        </>
    ),
    play: async ({ canvasElement }) => {
        await expect(getComputedStyle(within(canvasElement).getByRole("banner")).position).toBe("absolute");
    },
};

const longPage = <div style={{ height: 3000 }}>Text</div>;

/** Starts on top of the image, then stays at the top of the window. */
export const StickyOnTopOfImage: Story = {
    args: { data: { ...overlayData, isSticky: true } },
    render: (args) => (
        <>
            <HeaderContentBlock {...args} />
            <main>
                <div data-has-image-at-top style={{ height: 400, backgroundColor: "#75757d" }} />
                {longPage}
            </main>
        </>
    ),
    beforeEach: () => () => window.scrollTo({ top: 0 }),
    play: async ({ canvasElement }) => {
        const header = within(canvasElement).getByRole("banner");
        const image = canvasElement.querySelector("[data-has-image-at-top]") as HTMLElement;
        await expect(header.getBoundingClientRect().top).toBe(0);
        await expect(image.getBoundingClientRect().top).toBe(0);
        await expect(getComputedStyle(header.firstElementChild as Element, "::after").opacity).toBe("0");

        // It scrolls with the page first
        window.scrollTo({ top: 10 });
        await waitFor(() => expect(header.getBoundingClientRect().top).toBe(-10));
        await expect(image.getBoundingClientRect().top).toBe(-10);

        window.scrollTo({ top: 1000 });
        await waitFor(() => expect(getComputedStyle(header.firstElementChild as Element, "::after").opacity).toBe("1"));
        await waitFor(() => expect(header.getBoundingClientRect().top).toBe(-26));
    },
};

/** The opened menu must not cover the button that closes it. */
export const StickyMobileMenu: Story = {
    ...StickyOnTopOfImage,
    globals: { viewport: { value: "mobile1" } },
    play: async ({ canvasElement }) => {
        const header = within(canvasElement).getByRole("banner");
        const bar = header.firstElementChild as Element;
        window.scrollTo({ top: 1000 });
        await waitFor(() => expect(header.getBoundingClientRect().top).toBeLessThan(0));

        const button = within(canvasElement).getByRole("button", { name: "Menu" });
        await userEvent.click(button);
        const menuTop = button.nextElementSibling?.getBoundingClientRect().top;
        await expect(menuTop).toBe(bar.getBoundingClientRect().bottom + header.getBoundingClientRect().top);

        // The header moves down when the page scrolls behind the menu
        window.scrollTo({ top: 0 });
        await waitFor(() => expect(button.nextElementSibling?.getBoundingClientRect().top).toBe(bar.getBoundingClientRect().bottom));
    },
};

/** Takes its space at the top of the page, which doesn't change while scrolling. */
export const StickyWithoutImage: Story = {
    args: { data: { ...overlayData, isSticky: true } },
    render: (args) => (
        <>
            <HeaderContentBlock {...args} />
            <main>{longPage}</main>
        </>
    ),
    beforeEach: () => () => window.scrollTo({ top: 0 }),
    play: async ({ canvasElement }) => {
        const header = within(canvasElement).getByRole("banner");
        const main = within(canvasElement).getByRole("main");
        await expect(main.getBoundingClientRect().top).toBe(header.getBoundingClientRect().bottom);
        const mainTop = main.getBoundingClientRect().top + window.scrollY;

        window.scrollTo({ top: 1000 });
        await waitFor(() => expect(header.getBoundingClientRect().top).toBe(-26));
        await expect(main.getBoundingClientRect().top + window.scrollY).toBe(mainTop);
    },
};

/** The header must not cover the text. */
export const OnTopOfImageWithoutImage: Story = {
    args: { data: overlayData },
    render: (args) => (
        <>
            <HeaderContentBlock {...args} />
            <main>Text</main>
        </>
    ),
    play: async ({ canvasElement }) => {
        await expect(getComputedStyle(within(canvasElement).getByRole("banner")).position).toBe("static");
    },
};

export const ToggleSubmenu: Story = {
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        const [desktopToggle] = canvas.getAllByRole("button", { name: "Submenu of About us" });

        await expect(desktopToggle).toHaveAttribute("aria-expanded", "false");
        // A click would also hover the menu item, which opens the submenu before the click toggles it closed again.
        desktopToggle.focus();
        await userEvent.keyboard("{Enter}");
        await expect(desktopToggle).toHaveAttribute("aria-expanded", "true");
    },
};

export const Links: Story = {
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);

        await expect(canvas.getByRole("link", { name: "To the home page" })).toHaveAttribute("href", "/en");
        await expect(canvas.getAllByRole("link", { name: "About us", hidden: true })[0]).toHaveAttribute("href", "/en/about-us");
        await expect(canvas.getAllByRole("link", { name: "Blog", hidden: true })[0]).toHaveAttribute("href", "https://www.dextinity.com");
    },
};
