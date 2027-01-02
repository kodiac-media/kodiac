import { registerEnumType } from "@nestjs/graphql";

export enum LibraryType {
    movies = "movies",
    series = "series",
    anime = "anime",
    mixed = "mixed",
}
registerEnumType(LibraryType, {
    name: "LibraryType",
    valuesMap: { mixed: { description: "Movies and series. Files without a clear episode number are movies." } },
});

export enum LibraryScanStatus {
    idle = "idle",
    running = "running",
    failed = "failed",
}
registerEnumType(LibraryScanStatus, { name: "LibraryScanStatus" });

export enum LibraryScanError {
    mediaServiceUnavailable = "mediaServiceUnavailable",
    folderNotFound = "folderNotFound",
    folderEmpty = "folderEmpty",
    interrupted = "interrupted",
    unknown = "unknown",
}
registerEnumType(LibraryScanError, {
    name: "LibraryScanError",
    valuesMap: {
        folderEmpty: { description: "The library has files in a folder that is empty now. The disk is probably not mounted." },
        interrupted: { description: "The API was stopped during the scan" },
    },
});

export enum TitleType {
    movie = "movie",
    series = "series",
}
registerEnumType(TitleType, { name: "TitleType" });

export enum MetadataStatus {
    pending = "pending",
    matched = "matched",
    notFound = "notFound",
    failed = "failed",
}
registerEnumType(MetadataStatus, { name: "MetadataStatus" });

export enum MatchSource {
    manual = "manual",
    path = "path",
    anidb = "anidb",
    search = "search",
}
registerEnumType(MatchSource, {
    name: "MatchSource",
    description: "How the entry in the metadata source was found",
    valuesMap: {
        manual: { description: "Chosen by an admin. Scans keep it." },
        path: { description: "The path of the files contains the ID" },
        anidb: { description: "AniDB knows the name" },
        search: { description: "Search in the metadata source" },
    },
});

export enum NotFoundReason {
    noResults = "noResults",
    differentName = "differentName",
    differentYear = "differentYear",
    missingEntry = "missingEntry",
}
registerEnumType(NotFoundReason, {
    name: "NotFoundReason",
    valuesMap: {
        noResults: { description: "The search of the metadata source finds nothing" },
        differentName: { description: "The search only finds entries with another name" },
        differentYear: { description: "Entries with this name are from another year" },
        missingEntry: { description: "The assigned entry does not exist" },
    },
});

export enum FileProblemReason {
    unknownEpisode = "unknownEpisode",
    tooShort = "tooShort",
    tooLong = "tooLong",
}
registerEnumType(FileProblemReason, {
    name: "FileProblemReason",
    valuesMap: {
        unknownEpisode: { description: "The metadata source does not have the episode" },
        tooShort: { description: "Much shorter than the movie or episode, so probably incomplete" },
        tooLong: { description: "Much longer than the movie or episode, so probably something else" },
    },
});

export enum Language {
    de = "de",
    en = "en",
}
registerEnumType(Language, { name: "Language" });
export const languages = Object.values(Language);

export enum Genre {
    action = "action",
    adventure = "adventure",
    animation = "animation",
    comedy = "comedy",
    crime = "crime",
    documentary = "documentary",
    drama = "drama",
    family = "family",
    fantasy = "fantasy",
    history = "history",
    horror = "horror",
    kids = "kids",
    music = "music",
    mystery = "mystery",
    news = "news",
    reality = "reality",
    romance = "romance",
    scienceFiction = "scienceFiction",
    soap = "soap",
    talk = "talk",
    thriller = "thriller",
    war = "war",
    western = "western",
}
registerEnumType(Genre, { name: "Genre" });

export enum TitleField {
    genres = "genres",
    year = "year",
}
registerEnumType(TitleField, { name: "TitleField" });

export enum TranslatedField {
    name = "name",
    overview = "overview",
}
registerEnumType(TranslatedField, { name: "TranslatedField" });

export enum TitleImageType {
    poster = "poster",
    backdrop = "backdrop",
}
registerEnumType(TitleImageType, { name: "TitleImageType" });

export enum TitleBadge {
    newEpisodes = "newEpisodes",
    recentlyAdded = "recentlyAdded",
    topRated = "topRated",
}
registerEnumType(TitleBadge, {
    name: "TitleBadge",
    valuesMap: {
        newEpisodes: { description: "Episodes were added to a series that was already there" },
        recentlyAdded: { description: "One of the newest titles" },
        topRated: { description: "One of the best rated titles" },
    },
});

export enum MediaFileProblem {
    notRecognized = "notRecognized",
    unreadable = "unreadable",
}
registerEnumType(MediaFileProblem, {
    name: "MediaFileProblem",
    valuesMap: {
        notRecognized: { description: "The path contains no title or no episode number" },
        unreadable: { description: "ffprobe cannot read the file" },
    },
});

/** In the order in which clients show them */
export enum RatingSource {
    imdb = "imdb",
    rottenTomatoes = "rottenTomatoes",
    rottenTomatoesAudience = "rottenTomatoesAudience",
    metacritic = "metacritic",
    letterboxd = "letterboxd",
    trakt = "trakt",
    myAnimeList = "myAnimeList",
    tmdb = "tmdb",
}
registerEnumType(RatingSource, {
    name: "RatingSource",
    valuesMap: { rottenTomatoes: { description: "Ratings of critics" }, rottenTomatoesAudience: { description: "Ratings of the audience" } },
});
