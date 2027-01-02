import type { Genre, Language, TitleType } from "../entities/library.enums";
import type { EpisodeOrder, SeasonEpisodeCount } from "../entities/title.entity";
import type { LoadedRating } from "../ratings/ratings-provider";

export type ImageType = "poster" | "backdrop" | "still" | "logo";

interface TranslatedText {
    name: string | null;
    overview: string | null;
}

export interface MetadataCandidate {
    id: string;
    name: string;
    originalName: string;
    year: number | null;
    overview: string | null;
    posterPath: string | null;
}

export interface TitleMetadata {
    originalName: string;
    year: number | null;
    genres: Genre[];
    runtimeMinutes: number | null;
    posterPath: string | null;
    backdropPath: string | null;
    /** Empty for movies, specials are season 0 */
    seasonEpisodeCounts: SeasonEpisodeCount[];
    /** Other providers use it to find the title */
    imdbId: string | null;
    rating: LoadedRating | null;
    translations: Record<Language, TranslatedText>;
    /** Images with the name of the title, `null` if there is none for the language */
    logos: Record<Language, TitleLogo | null>;
    /** Paths of landscape images with the name of the title, `null` if there is none for the language */
    thumbnails: Record<Language, string | null>;
}

export interface TitleLogo {
    path: string;
    aspectRatio: number;
}

export interface ReleaseYears {
    year: number | null;
    /** Empty for movies */
    seasons: { season: number; year: number | null }[];
}

export interface TitleImages {
    posters: TitleImage[];
    backdrops: TitleImage[];
    /** Without vector images */
    logos: TitleImage[];
}

export interface TitleImage {
    path: string;
    /** ISO 639-1 code of the text in the image, `null` without text */
    language: string | null;
    width: number;
    height: number;
}

interface EpisodeMetadata {
    number: number;
    airDate: string | null;
    runtimeMinutes: number | null;
    stillPath: string | null;
    translations: Record<Language, TranslatedText>;
}

export interface SeasonMetadata {
    posterPath: string | null;
    episodes: EpisodeMetadata[];
}

export interface SearchOptions {
    name: string;
    year?: number | null;
    language: Language;
}

/** Source of titles, descriptions and images. The IDs are only valid for the same provider. */
export abstract class MetadataProvider {
    abstract isConfigured(): Promise<boolean>;

    abstract searchMovies(options: SearchOptions): Promise<MetadataCandidate[]>;
    abstract searchSeries(options: SearchOptions): Promise<MetadataCandidate[]>;

    /** The following methods return `null` if the ID does not exist. */
    abstract getMovie(id: string): Promise<TitleMetadata | null>;
    abstract getSeries(id: string): Promise<TitleMetadata | null>;
    abstract getReleaseYears(type: TitleType, id: string): Promise<ReleaseYears | null>;
    abstract getSeason(seriesId: string, season: number): Promise<SeasonMetadata | null>;

    /** Returns other orders of the episodes, for example of DVDs or other countries, without specials before the first season. */
    abstract getEpisodeOrders(seriesId: string): Promise<Omit<EpisodeOrder, "isContinuous">[]>;

    /** Returns the images without text or with a text in the original language or a language of Kodiac. The best rated ones come first. */
    abstract getMovieImages(id: string): Promise<TitleImages | null>;
    abstract getSeriesImages(id: string): Promise<TitleImages | null>;

    abstract getSeasonPosters(seriesId: string, season: number): Promise<TitleImage[] | null>;
    /** Returns scene images in all languages */
    abstract getEpisodeStills(seriesId: string, season: number, episode: number): Promise<TitleImage[] | null>;

    /** Returns an image that is at least `width` pixels wide, if there is one */
    abstract getImageUrl(path: string, type: ImageType, width: number): string;
}
