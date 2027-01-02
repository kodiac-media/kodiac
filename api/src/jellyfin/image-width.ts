import dextinityConfig from "@src/dextinity-config.json";
import type { Request } from "express";

import { getQueryNumber } from "./query";

const DEFAULT_WIDTH = 1920;
const availableWidths = [...dextinityConfig.images.imageSizes, ...dextinityConfig.images.deviceSizes].sort((a, b) => a - b);

/** Returns the next larger width that Kodiac stores. Clients ask for a width, a height or both. */
export function getImageWidth(query: Request["query"], aspectRatio: number): number {
    const widths = ["maxWidth", "width", "fillWidth"].map((name) => getQueryNumber(query, name));
    const heights = ["maxHeight", "height", "fillHeight"].map((name) => getQueryNumber(query, name));
    const wanted = [...widths, ...heights.map((height) => height && height * aspectRatio)].filter((width) => width !== undefined && width > 0);
    const width = wanted.length > 0 ? Math.min(...(wanted as number[])) : DEFAULT_WIDTH;
    return availableWidths.find((available) => available >= width) ?? availableWidths[availableWidths.length - 1];
}
