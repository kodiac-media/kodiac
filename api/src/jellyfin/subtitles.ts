const HEADER = "WEBVTT";

/** Joins the parts of a file. Cues at the border of two parts are in both of them. */
export function joinSubtitles(parts: string[]): string {
    const cues = new Set(
        parts.flatMap((part) =>
            part
                .replaceAll("\r\n", "\n")
                .split(/\n{2,}/)
                .map((cue) => cue.trim())
                .filter((cue) => cue.includes("-->")),
        ),
    );
    return `${[HEADER, ...cues].join("\n\n")}\n`;
}

/** Splits the duration of a file into ranges. */
export function getRanges(durationMs: number, maxMs: number): { from: number; to: number }[] {
    return Array.from({ length: Math.ceil(durationMs / maxMs) }, (_, index) => ({
        from: index * maxMs,
        to: Math.min((index + 1) * maxMs, durationMs),
    }));
}
