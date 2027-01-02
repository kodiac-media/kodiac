interface TitleWithGenres {
    genres: string[];
}

/** Puts titles first that share more of their genres with the given one. Keeps the order of equally similar titles. */
export function sortBySimilarity<Title extends TitleWithGenres>(titles: Title[], { genres }: TitleWithGenres): Title[] {
    const getSimilarity = (title: Title) => {
        const sharedCount = title.genres.filter((genre) => genres.includes(genre)).length;
        return sharedCount / new Set([...title.genres, ...genres]).size;
    };
    return titles.toSorted((a, b) => getSimilarity(b) - getSimilarity(a));
}
