import { Genre } from "@src/library/entities/library.enums";

import { createIdFromName } from "./ids";

/** Apps show these names as they are, so they are not translated. */
const genreNames: Record<Genre, string> = {
    action: "Action",
    adventure: "Adventure",
    animation: "Animation",
    comedy: "Comedy",
    crime: "Crime",
    documentary: "Documentary",
    drama: "Drama",
    family: "Family",
    fantasy: "Fantasy",
    history: "History",
    horror: "Horror",
    kids: "Kids",
    music: "Music",
    mystery: "Mystery",
    news: "News",
    reality: "Reality",
    romance: "Romance",
    scienceFiction: "Science Fiction",
    soap: "Soap",
    talk: "Talk",
    thriller: "Thriller",
    war: "War",
    western: "Western",
};

export function getGenreItem(genre: Genre): { Id: string; Name: string } {
    return { Id: createIdFromName(`genre:${genre}`), Name: genreNames[genre] };
}

/** Finds genres by their name or their ID. */
export function findGenres(namesOrIds: string[]): Genre[] {
    const wanted = namesOrIds.map((value) => value.toLowerCase());
    return Object.values(Genre).filter((genre) => {
        const { Id, Name } = getGenreItem(genre);
        return wanted.includes(Id) || wanted.includes(Name.toLowerCase());
    });
}
