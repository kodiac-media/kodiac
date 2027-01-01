import type { GQLRatingSource } from "@src/graphql.generated";
import type { IntlShape } from "react-intl";

interface Rating {
    source: GQLRatingSource;
    value: number;
    scale: number;
}

const percentSources: GQLRatingSource[] = ["rottenTomatoes", "rottenTomatoesAudience", "trakt"];

/** Formats the value like the source does. `scale` is missing for percentages. */
export function formatRating({ formatNumber }: Pick<IntlShape, "formatNumber">, { source, value, scale }: Rating): { value: string; scale?: string } {
    if (percentSources.includes(source)) {
        return { value: formatNumber(value / scale, { style: "percent" }) };
    }
    const digits = scale < 100 ? 1 : 0;
    return { value: formatNumber(value, { minimumFractionDigits: digits, maximumFractionDigits: digits }), scale: formatNumber(scale) };
}
