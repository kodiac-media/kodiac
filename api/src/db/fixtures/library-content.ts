import { type Language, LibraryType, TitleType } from "@src/library/entities/library.enums";

import type { VideoFixture } from "./fixture-files";

interface TitleFixture {
    type: TitleType;
    name: string;
    year: number;
    runtimeMinutes?: number;
    genres: string[];
    overview: Record<Language, string>;
    /** Of the poster and the background */
    colors: [string, string];
    /** Names of all episodes of the first season */
    episodes?: string[];
}

export interface LibraryFixture {
    name: string;
    type: LibraryType;
    folder: string;
    titles: TitleFixture[];
    /** By path in the folder of the library */
    videos: Record<string, VideoFixture>;
    damagedVideos: string[];
}

const episode: VideoFixture = { height: 720, audio: ["eng"] };

/** Titles that exist on TMDB, so that a scan with a token loads their real metadata and images. */
export const libraries: LibraryFixture[] = [
    {
        name: "Filme",
        type: LibraryType.movies,
        folder: "movies",
        titles: [
            {
                type: TitleType.movie,
                name: "Big Buck Bunny",
                year: 2008,
                runtimeMinutes: 10,
                genres: ["Animation", "Comedy"],
                overview: {
                    de: "Ein gutmütiger Hase wird von drei Nagetieren geärgert und plant seine Rache.",
                    en: "A good-natured rabbit is bullied by three rodents and plans his revenge.",
                },
                colors: ["0x7cb342", "0x1b5e20"],
            },
            {
                type: TitleType.movie,
                name: "Sintel",
                year: 2010,
                runtimeMinutes: 15,
                genres: ["Animation", "Fantasy"],
                overview: {
                    de: "Eine junge Frau sucht den kleinen Drachen, mit dem sie sich angefreundet hat.",
                    en: "A young woman searches for the little dragon that she made friends with.",
                },
                colors: ["0xff8f00", "0x4e342e"],
            },
            {
                type: TitleType.movie,
                name: "Tears of Steel",
                year: 2012,
                runtimeMinutes: 12,
                genres: ["Science Fiction"],
                overview: {
                    de: "Eine Gruppe von Kämpfern und Wissenschaftlern versucht in Amsterdam, die Welt vor Robotern zu retten.",
                    en: "A group of warriors and scientists tries to save the world from robots in Amsterdam.",
                },
                colors: ["0x4fc3f7", "0x1a237e"],
            },
        ],
        videos: {
            "Big Buck Bunny (2008)/Big Buck Bunny (2008) - 1080p.mkv": { height: 1080, audio: ["eng"] },
            "Big Buck Bunny (2008)/Big Buck Bunny (2008) - 720p.mkv": { height: 720, audio: ["eng"] },
            "Sintel (2010)/Sintel (2010).mkv": { height: 1080, audio: ["eng", "ger"], subtitles: ["eng", "ger"] },
            "Tears of Steel (2012)/Tears of Steel (2012).mkv": { height: 720, audio: ["eng"], subtitles: ["ger"] },
        },
        damagedVideos: ["Damaged (2020).mkv"],
    },
    {
        name: "Serien",
        type: LibraryType.series,
        folder: "series",
        titles: [
            {
                type: TitleType.series,
                name: "Pioneer One",
                year: 2010,
                genres: ["Drama", "Science Fiction"],
                overview: {
                    de: "Ein Objekt aus dem All stürzt in Montana ab. Die Ermittler finden darin einen Überlebenden.",
                    en: "An object from space crashes in Montana. The investigators find a survivor inside.",
                },
                colors: ["0xe53935", "0x212121"],
                episodes: ["Earthfall", "The Man From Mars", "Alone in the Night", "Triangular Diplomacy", "Sea Change", "War of the World"],
            },
        ],
        // The other episodes are missing on purpose
        videos: {
            "Pioneer One (2010)/Season 01/Pioneer One S01E01.mkv": episode,
            "Pioneer One (2010)/Season 01/Pioneer One S01E02.mkv": episode,
            "Pioneer One (2010)/Season 01/Pioneer One S01E03.mkv": episode,
            "Pioneer One (2010)/Season 01/Pioneer One S01E05.mkv": episode,
        },
        damagedVideos: [],
    },
];
