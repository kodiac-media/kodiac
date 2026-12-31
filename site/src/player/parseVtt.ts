export interface SubtitleCue {
    start: number;
    end: number;
    text: string;
    isAtTop: boolean;
}

const timingPattern = /^(\S+) --> (\S+)(.*)$/;

/** Reads the simple WebVTT files of the media service. */
export function parseVtt(vtt: string): SubtitleCue[] {
    return vtt.split(/\n{2,}/).flatMap((block) => {
        const lines = block.trim().split("\n");
        const timingLine = lines.findIndex((line) => timingPattern.test(line));
        const timing = timingPattern.exec(lines[timingLine] ?? "");
        if (!timing) {
            return [];
        }
        const [, start, end, settings] = timing;
        return [{ start: parseTime(start), end: parseTime(end), text: lines.slice(timingLine + 1).join("\n"), isAtTop: settings.includes("line:0") }];
    });
}

/** The hours can be missing. */
function parseTime(time: string): number {
    return time.split(":").reduce((seconds, part) => seconds * 60 + Number(part), 0);
}
