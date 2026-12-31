import { execFile } from "child_process";
import { existsSync } from "fs";
import { mkdir, readFile, rename, rm, writeFile } from "fs/promises";
import { tmpdir } from "os";
import path from "path";
import { promisify } from "util";

const run = promisify(execFile);

const DURATION_SECONDS = 60;

export interface VideoFixture {
    height: number;
    /** Language codes, one stream each */
    audio: string[];
    subtitles?: string[];
}

/** Creates a test pattern that shows the elapsed seconds. Does nothing if the file exists, so that the next scan does not see it as changed. */
export async function createVideo(file: string, { height, audio, subtitles = [] }: VideoFixture): Promise<void> {
    if (existsSync(file)) {
        return;
    }
    await mkdir(path.dirname(file), { recursive: true });

    const subtitleFile = path.join(tmpdir(), "kodiac-fixture.srt");
    await writeFile(subtitleFile, "1\n00:00:01,000 --> 00:00:50,000\nKodiac\n");
    // The leading dot hides the file from scans until it is complete
    const partialFile = path.join(path.dirname(file), `.${path.basename(file)}`);

    const size = `${Math.round((height * 16) / 9)}x${height}`;
    const inputs = [
        ["-f", "lavfi", "-i", `testsrc=size=${size}:rate=24`],
        ...audio.map((_, index) => ["-f", "lavfi", "-i", `sine=frequency=${220 * (index + 1)}`]),
        ...subtitles.map(() => ["-i", subtitleFile]),
    ];
    const languages = [
        ...audio.map((language, index) => [`-metadata:s:a:${index}`, `language=${language}`]),
        ...subtitles.map((language, index) => [`-metadata:s:s:${index}`, `language=${language}`]),
    ];
    const codecs = ["-c:v", "libx264", "-preset", "veryfast", "-crf", "35", "-pix_fmt", "yuv420p", "-c:a", "aac", "-c:s", "srt"];
    try {
        await runFfmpeg([
            ...inputs.flat(),
            ...inputs.flatMap((_, index) => ["-map", String(index)]),
            ...codecs,
            ...languages.flat(),
            ...["-t", String(DURATION_SECONDS), partialFile],
        ]);
        await rename(partialFile, file);
    } finally {
        await rm(partialFile, { force: true });
    }
}

export async function createDamagedVideo(file: string): Promise<void> {
    await mkdir(path.dirname(file), { recursive: true });
    if (!existsSync(file)) {
        await writeFile(file, "This is not a video");
    }
}

export async function createImage({ width, height, colors }: { width: number; height: number; colors: [string, string] }): Promise<Buffer> {
    const file = path.join(tmpdir(), "kodiac-fixture.jpg");
    const [top, bottom] = colors.map((color) => `color=${color}:size=${width}x${height},format=gbrp`);
    const gradient = `${top}[top];${bottom}[bottom];[top][bottom]blend=all_expr='A*(1-Y/H)+B*Y/H'`;
    await runFfmpeg(["-f", "lavfi", "-i", gradient, "-frames:v", "1", "-q:v", "3", file]);
    return readFile(file);
}

async function runFfmpeg(args: string[]): Promise<void> {
    await run(process.env.FFMPEG_PATH ?? "ffmpeg", ["-v", "error", "-y", ...args]);
}
