/**
 * For `--partly-white-logo-filter`, because CSS can only refer to filters in the same document. It subtracts the smallest
 * of the three color values of each pixel, so white becomes black and strong colors only get a little darker.
 */
export const PartlyWhiteLogoFilter = () => (
    <svg width={0} height={0} style={{ position: "absolute" }} aria-hidden>
        <filter id="partly-white-logo" colorInterpolationFilters="sRGB">
            <feColorMatrix in="SourceGraphic" values="1 0 0 0 0  1 0 0 0 0  1 0 0 0 0  0 0 0 1 0" result="red" />
            <feColorMatrix in="SourceGraphic" values="0 1 0 0 0  0 1 0 0 0  0 1 0 0 0  0 0 0 1 0" result="green" />
            <feColorMatrix in="SourceGraphic" values="0 0 1 0 0  0 0 1 0 0  0 0 1 0 0  0 0 0 1 0" result="blue" />
            <feBlend in="red" in2="green" mode="darken" result="smallest" />
            <feBlend in="smallest" in2="blue" mode="darken" result="smallest" />
            <feBlend in="smallest" in2="SourceGraphic" mode="difference" />
            <feComposite in2="SourceAlpha" operator="in" />
        </filter>
    </svg>
);
