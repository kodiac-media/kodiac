/** The light theme uses this filter for bright logos, see `--bright-logo-filter`. CSS can only refer to filters in the same document. */
export const BrightLogoFilter = () => (
    <svg width={0} height={0} style={{ position: "absolute" }} aria-hidden>
        <filter id="bright-logo-filter" colorInterpolationFilters="sRGB">
            {/* The brighter a pixel is, the darker it gets. White becomes almost black, a strong red stays the same. */}
            <feColorMatrix values="0.2126 0.7152 0.0722 0 0  0.2126 0.7152 0.0722 0 0  0.2126 0.7152 0.0722 0 0  0 0 0 0 1" />
            <feComponentTransfer result="factor">
                <feFuncR type="table" tableValues="1 1 1 0.9 0.75 0.6 0.5 0.45 0.45 0.3 0.08" />
                <feFuncG type="table" tableValues="1 1 1 0.9 0.75 0.6 0.5 0.45 0.45 0.3 0.08" />
                <feFuncB type="table" tableValues="1 1 1 0.9 0.75 0.6 0.5 0.45 0.45 0.3 0.08" />
            </feComponentTransfer>
            <feComposite in="SourceGraphic" in2="factor" operator="arithmetic" k1={1} k2={0} k3={0} k4={0} />
        </filter>
    </svg>
);
