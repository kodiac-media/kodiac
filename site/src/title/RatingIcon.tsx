import { SvgUse } from "@src/common/helpers/SvgUse";
import type { ComponentProps } from "react";

import { getRatingIcon } from "./getRatingIcon";

interface RatingIconProps {
    rating: Parameters<typeof getRatingIcon>[0];
    height: number;
    className?: ComponentProps<"svg">["className"];
}

/** Shows the source of a rating. The icons are drawn for Kodiac, because most sources don't allow others to use their logos. */
export const RatingIcon = ({ rating, height, className }: RatingIconProps) => {
    const { name, aspectRatio, color } = getRatingIcon(rating);
    return (
        <SvgUse
            href={`/assets/icons/ratings/${name}.svg#root`}
            width={Math.round(height * aspectRatio)}
            height={height}
            className={className}
            style={{ color }}
        />
    );
};
