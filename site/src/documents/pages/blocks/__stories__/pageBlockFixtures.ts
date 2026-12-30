import type { BasicStageBlockData } from "@src/blocks.generated";
import { createHeading, createImageMedia, createParagraph, createRichText, loremIpsum } from "@src/storybook/blockFixtures";

export function createBasicStage({
    headline = "Welcome to Kodiac",
    seed = "stage",
    alignment = "left",
    overlay = 50,
}: { headline?: string; seed?: string; alignment?: BasicStageBlockData["alignment"]; overlay?: number } = {}): BasicStageBlockData {
    return {
        media: createImageMedia({ seed }),
        heading: createHeading({ headline, eyebrow: "Eyebrow", level: 1 }),
        text: createRichText(createParagraph(loremIpsum)),
        overlay,
        alignment,
    };
}
