import type { Library } from "@src/library/entities/library.entity";
import { LibraryType } from "@src/library/entities/library.enums";

const movieFolders = ["movies", "filme"];
const seriesFolders = ["series", "serien", "shows", "tv", "tv shows"];

const definitions = [
    { name: "Filme", type: LibraryType.movies, folderNames: movieFolders },
    { name: "Serien", type: LibraryType.series, folderNames: seriesFolders },
    { name: "Anime", type: LibraryType.anime, folderNames: ["anime", "animes"] },
    { name: "Gemischt", type: LibraryType.mixed, folderNames: [...movieFolders, ...seriesFolders] },
];

/** `folders` are the folders in the media root. Libraries without a folder are left out. */
export function findLibraries(folders: string[]): Pick<Library, "name" | "type" | "folders">[] {
    return definitions
        .map(({ name, type, folderNames }) => ({ name, type, folders: folders.filter((folder) => folderNames.includes(folder.toLowerCase())) }))
        .filter((library) => library.folders.length > 0);
}
