import type { MediaFile } from "./entities/media-file.entity";

type FileWithEdition = Pick<MediaFile, "edition" | "problem" | "videoStreams">;

interface FilesOfEdition<File> {
    /** Empty for the normal edition */
    name: string;
    /** The one with the highest resolution comes first */
    files: [File, ...File[]];
}

/** Groups the playable files of a movie by their edition. The normal edition comes first. */
export function groupByEdition<File extends FileWithEdition>(files: File[]): FilesOfEdition<File>[] {
    const editions = new Map<string, [File, ...File[]]>();
    for (const file of files.filter(({ problem }) => !problem).toSorted((a, b) => getPixels(b) - getPixels(a))) {
        const name = file.edition ?? "";
        const others = editions.get(name);
        if (others) {
            others.push(file);
        } else {
            editions.set(name, [file]);
        }
    }
    return [...editions].map(([name, filesOfEdition]) => ({ name, files: filesOfEdition })).sort((a, b) => a.name.localeCompare(b.name, "en"));
}

function getPixels({ videoStreams: [video] }: FileWithEdition): number {
    return video ? video.width * video.height : 0;
}
