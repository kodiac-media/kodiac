import type { HeadingBlockData, LinkBlockData, RichTextBlockData, SpaceBlockData, TipTapNode } from "@src/blocks.generated";

export const loremIpsum =
    "Lorem ipsum dolor sit amet, consetetur sadipscing elitr, sed diam nonumy eirmod tempor invidunt ut labore et dolore magna aliquyam erat, sed diam voluptua.";

export function createRichText(...content: TipTapNode[]): RichTextBlockData {
    return { tipTapContent: { type: "doc", content } };
}

export const emptyRichText: RichTextBlockData = createRichText();

export function createParagraph(text: string, { textBlockStyle }: { textBlockStyle?: "standard" | "small" } = {}): TipTapNode {
    return { type: "textBlock", attrs: { textBlock: "paragraph", textBlockStyle }, content: [{ type: "text", text }] };
}

export function createHeadingNode(
    text: string,
    { level = 2, textBlockStyle }: { level?: 1 | 2 | 3 | 4 | 5 | 6; textBlockStyle?: string } = {},
): TipTapNode {
    return { type: "textBlock", attrs: { textBlock: `heading-${level}`, textBlockStyle }, content: [{ type: "text", text }] };
}

export function createList(type: "bulletList" | "orderedList", ...items: Array<string | TipTapNode[]>): TipTapNode {
    return {
        type,
        content: items.map((item) => ({
            type: "listItem",
            content: typeof item === "string" ? [createParagraph(item)] : item,
        })),
    };
}

export function createExternalLink(targetUrl = "https://www.dextinity.com"): LinkBlockData {
    const props = { targetUrl, openInNewWindow: false, noFollow: false };
    return { attachedBlocks: [{ type: "external", props }], activeType: "external", block: { type: "external", props } };
}

export function createInternalLink(path = "/about-us"): LinkBlockData {
    const props = {
        targetPage: { id: "storybook-page", name: "About us", path, documentType: "Page" },
    };
    return { attachedBlocks: [{ type: "internal", props }], activeType: "internal", block: { type: "internal", props } };
}

export function createHeading({
    headline,
    eyebrow,
    level = 2,
}: {
    headline: string;
    eyebrow?: string;
    level?: 1 | 2 | 3 | 4 | 5 | 6;
}): HeadingBlockData {
    return {
        eyebrow: eyebrow ? createRichText(createParagraph(eyebrow)) : emptyRichText,
        headline: createRichText(createHeadingNode(headline, { level })),
    };
}

export function createBlocksItems<Props>(
    items: Array<{ type: string; props: Props }>,
): Array<{ key: string; visible: boolean; type: string; props: Props; userGroup: "all" }> {
    return items.map(({ type, props }, index) => ({ key: `${type}${index}`, visible: true, type, props, userGroup: "all" }));
}

// Two blocks named `Space` exist in the block meta, so the generated `SpaceBlockData` merges both. The site's space block only has `spacing`.
export function createSpace(spacing: SpaceBlockData["spacing"]): SpaceBlockData {
    return { spacing } as SpaceBlockData;
}
