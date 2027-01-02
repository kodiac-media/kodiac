import { Inject, Injectable } from "@nestjs/common";
import { Config } from "@src/config/config";
import { CONFIG } from "@src/config/config.module";
import { SettingsService } from "@src/settings/settings.service";
import { setTimeout as sleep } from "timers/promises";

import { Genre, Language, languages, RatingSource, TitleType } from "../entities/library.enums";
import type { EpisodeOrder } from "../entities/title.entity";
import type { LoadedRating } from "../ratings/ratings-provider";
import {
    type ImageType,
    type MetadataCandidate,
    MetadataProvider,
    type ReleaseYears,
    type SearchOptions,
    type SeasonMetadata,
    type TitleImage,
    type TitleImages,
    type TitleMetadata,
} from "./metadata-provider";
import { isSameName } from "./pick-best-match";

const TIMEOUT_MS = 15_000;
const MAX_ATTEMPTS = 4;
const DEFAULT_RETRY_SECONDS = 2;

const locales: Record<Language, string> = { de: "de-DE", en: "en-US" };
// The widths that TMDB offers besides the original
const imageWidths = { poster: [92, 154, 185, 342, 500, 780], backdrop: [300, 780, 1280], still: [92, 185, 300], logo: [92, 154, 185, 300, 500] };

// By ID in TMDB. Leaves out "TV movie", because it says nothing about the content.
const genresById: Record<number, Genre[] | undefined> = {
    28: [Genre.action],
    12: [Genre.adventure],
    16: [Genre.animation],
    35: [Genre.comedy],
    80: [Genre.crime],
    99: [Genre.documentary],
    18: [Genre.drama],
    10751: [Genre.family],
    14: [Genre.fantasy],
    36: [Genre.history],
    27: [Genre.horror],
    10402: [Genre.music],
    9648: [Genre.mystery],
    10749: [Genre.romance],
    878: [Genre.scienceFiction],
    53: [Genre.thriller],
    10752: [Genre.war],
    37: [Genre.western],
    // Only for series
    10759: [Genre.action, Genre.adventure],
    10762: [Genre.kids],
    10763: [Genre.news],
    10764: [Genre.reality],
    10765: [Genre.scienceFiction, Genre.fantasy],
    10766: [Genre.soap],
    10767: [Genre.talk],
    10768: [Genre.war],
};

// TMDB returns names like `Folge 5` for episodes without a translated name
const PLACEHOLDER_EPISODE_NAME = /^(episode|folge) \d+$/i;
const IMDB_ID = /^tt\d+$/;
// Images without text have this language or `null`
const NO_LANGUAGE = "xx";
const LATIN_TEXT = /\p{Script=Latin}|^[^\p{L}]*$/u;

interface TmdbSearchResult {
    id: number;
    title?: string;
    name?: string;
    original_title?: string;
    original_name?: string;
    release_date?: string;
    first_air_date?: string;
    overview?: string;
    poster_path?: string | null;
}

interface TmdbTitle extends TmdbSearchResult {
    original_language: string;
    runtime?: number | null;
    episode_run_time?: number[];
    poster_path: string | null;
    backdrop_path: string | null;
    genres: { id: number }[];
    seasons?: { season_number: number; episode_count: number; air_date?: string | null }[];
    vote_average?: number;
    vote_count?: number;
    external_ids?: { imdb_id?: string | null };
    images?: { logos?: TmdbImage[]; backdrops?: TmdbImage[] };
}

interface TmdbImage {
    file_path: string;
    iso_639_1: string | null;
    width: number;
    height: number;
}

interface TmdbEpisodeGroup {
    name: string;
    groups: { order: number; episodes: { order: number; season_number: number; episode_number: number }[] }[];
}

interface TmdbSeason {
    poster_path: string | null;
    episodes: {
        episode_number: number;
        name?: string;
        overview?: string;
        air_date?: string | null;
        runtime?: number | null;
        still_path?: string | null;
    }[];
}

@Injectable()
export class TmdbProvider extends MetadataProvider {
    constructor(
        @Inject(CONFIG) private readonly config: Config,
        private readonly settingsService: SettingsService,
    ) {
        super();
    }

    async isConfigured(): Promise<boolean> {
        return Boolean(await this.getToken());
    }

    async isTokenValid(token: string): Promise<boolean> {
        const response = await this.request(new URL(`${this.config.tmdb.apiUrl}/authentication`), token);
        if (!response.ok && response.status !== 401) {
            throw new Error(`TMDB responded with ${response.status}`);
        }
        return response.ok;
    }

    searchMovies({ year, ...options }: SearchOptions): Promise<MetadataCandidate[]> {
        return this.search("/search/movie", { ...options, ...(year ? { year } : {}) });
    }

    searchSeries({ year, ...options }: SearchOptions): Promise<MetadataCandidate[]> {
        return this.search("/search/tv", { ...options, ...(year ? { first_air_date_year: year } : {}) });
    }

    getMovie(id: string): Promise<TitleMetadata | null> {
        return this.getTitle(`/movie/${encodeURIComponent(id)}`);
    }

    getSeries(id: string): Promise<TitleMetadata | null> {
        return this.getTitle(`/tv/${encodeURIComponent(id)}`);
    }

    async getReleaseYears(type: TitleType, id: string): Promise<ReleaseYears | null> {
        const title = await this.get<TmdbTitle>(`/${type === TitleType.movie ? "movie" : "tv"}/${encodeURIComponent(id)}`, {});
        return (
            title && {
                year: parseYear(title.release_date ?? title.first_air_date),
                seasons: (title.seasons ?? []).map(({ season_number, air_date }) => ({ season: season_number, year: parseYear(air_date) })),
            }
        );
    }

    async getSeason(seriesId: string, season: number): Promise<SeasonMetadata | null> {
        const path = `/tv/${encodeURIComponent(seriesId)}/season/${season}`;
        const localized = await this.getForAllLanguages<TmdbSeason>(path);
        if (!localized) {
            return null;
        }

        return {
            posterPath: localized.en.poster_path,
            episodes: localized.en.episodes.map((episode) => ({
                number: episode.episode_number,
                airDate: episode.air_date || null,
                runtimeMinutes: episode.runtime || null,
                stillPath: episode.still_path || null,
                translations: mapLanguages((language) => {
                    const translated = localized[language].episodes.find(({ episode_number }) => episode_number === episode.episode_number);
                    const name = translated?.name;
                    return {
                        name: name && !PLACEHOLDER_EPISODE_NAME.test(name) ? name : null,
                        overview: translated?.overview || null,
                    };
                }),
            })),
        };
    }

    async getEpisodeOrders(seriesId: string): Promise<Omit<EpisodeOrder, "isContinuous">[]> {
        const list = await this.get<{ results: { id: string }[] }>(`/tv/${encodeURIComponent(seriesId)}/episode_groups`, {});
        const orders = await Promise.all((list?.results ?? []).map(({ id }) => this.get<TmdbEpisodeGroup>(`/tv/episode_group/${id}`, {})));
        return orders.flatMap((order) => {
            if (!order) {
                return [];
            }
            // The first part has the number 0 if it contains specials
            const parts = order.groups.length > 1 ? order.groups.filter(({ order: number }) => number > 0) : order.groups;
            return {
                name: order.name,
                seasons: parts
                    .toSorted((a, b) => a.order - b.order)
                    .map(({ order: number, episodes }) => ({
                        number,
                        episodes: episodes
                            .toSorted((a, b) => a.order - b.order)
                            .map(({ season_number, episode_number }) => ({ season: season_number, episode: episode_number })),
                    })),
            };
        });
    }

    getMovieImages(id: string): Promise<TitleImages | null> {
        return this.getTitleImages(`/movie/${encodeURIComponent(id)}`);
    }

    getSeriesImages(id: string): Promise<TitleImages | null> {
        return this.getTitleImages(`/tv/${encodeURIComponent(id)}`);
    }

    async getSeasonPosters(seriesId: string, season: number): Promise<TitleImage[] | null> {
        const path = `/tv/${encodeURIComponent(seriesId)}`;
        const [series, images] = await Promise.all([
            this.get<TmdbTitle>(path, {}),
            this.get<{ posters: TmdbImage[] }>(`${path}/season/${season}/images`, {}),
        ]);
        return series && images && mapUsedImages(images.posters, series);
    }

    async getEpisodeStills(seriesId: string, season: number, episode: number): Promise<TitleImage[] | null> {
        const images = await this.get<{ stills: TmdbImage[] }>(`/tv/${encodeURIComponent(seriesId)}/season/${season}/episode/${episode}/images`, {});
        return images && images.stills.map(mapImage);
    }

    getImageUrl(path: string, type: ImageType, width: number): string {
        const availableWidth = imageWidths[type].find((imageWidth) => imageWidth >= width);
        return `${this.config.tmdb.imageUrl}/${availableWidth ? `w${availableWidth}` : "original"}${path}`;
    }

    private async search(path: string, { name, language, ...params }: { name: string; language: Language } & Record<string, string | number>) {
        const response = await this.get<{ results: TmdbSearchResult[] }>(path, {
            ...params,
            query: name,
            language: locales[language],
            include_adult: "false",
        });
        return (response?.results ?? []).map((result) => ({
            id: String(result.id),
            name: result.title ?? result.name ?? "",
            originalName: result.original_title ?? result.original_name ?? "",
            year: parseYear(result.release_date ?? result.first_air_date),
            overview: result.overview || null,
            posterPath: result.poster_path ?? null,
        }));
    }

    private async getTitle(path: string): Promise<TitleMetadata | null> {
        const localized = await this.getForAllLanguages<TmdbTitle>(path, {
            append_to_response: "external_ids,images",
            include_image_language: languages.join(","),
        });
        if (!localized) {
            return null;
        }

        const title = localized.en;
        const originalName = title.original_title ?? title.original_name ?? "";
        const translations = mapLanguages((language) => {
            const { title: movieName, name: seriesName, overview } = localized[language];
            const name = movieName ?? seriesName;
            // Without a translation, TMDB returns the original name, for example in Japanese characters
            const isTranslated = name !== originalName || title.original_language === language || LATIN_TEXT.test(originalName);
            return { name: (isTranslated && name) || null, overview: overview || null };
        });
        const getName = (language: Language) => translations[language].name ?? translations.en.name;
        return {
            originalName,
            year: parseYear(title.release_date ?? title.first_air_date),
            genres: [...new Set(title.genres.flatMap(({ id }) => genresById[id] ?? []))],
            runtimeMinutes: title.runtime || title.episode_run_time?.[0] || null,
            posterPath: title.poster_path,
            backdropPath: title.backdrop_path,
            seasonEpisodeCounts: (title.seasons ?? []).map(({ season_number, episode_count }) => ({
                season: season_number,
                episodes: episode_count,
            })),
            imdbId: getImdbId(title),
            rating: getRating(title),
            translations,
            logos: mapLanguages((language) => {
                const logo = pickImageWithName(getUsableLogos(title.images?.logos), language, getName);
                return logo ? { path: logo.file_path, aspectRatio: logo.width / logo.height } : null;
            }),
            // TMDB has no separate type for them, but a background only has a language if it contains text
            thumbnails: mapLanguages((language) => pickImageWithName(title.images?.backdrops ?? [], language, getName)?.file_path ?? null),
        };
    }

    private async getTitleImages(path: string): Promise<TitleImages | null> {
        const [title, images] = await Promise.all([
            this.get<TmdbTitle>(path, {}),
            this.get<{ posters: TmdbImage[]; backdrops: TmdbImage[]; logos?: TmdbImage[] }>(`${path}/images`, {}),
        ]);
        return (
            title &&
            images && {
                posters: mapUsedImages(images.posters, title),
                backdrops: mapUsedImages(images.backdrops, title),
                logos: mapUsedImages(getUsableLogos(images.logos), title),
            }
        );
    }

    private async getForAllLanguages<T>(path: string, params: Record<string, string> = {}): Promise<Record<Language, T> | null> {
        const responses = await Promise.all(languages.map((language) => this.get<T>(path, { ...params, language: locales[language] })));
        if (responses.some((response) => response === null)) {
            return null;
        }
        return mapLanguages((language) => responses[languages.indexOf(language)] as T);
    }

    private async get<T>(path: string, params: Record<string, string | number>): Promise<T | null> {
        const url = new URL(`${this.config.tmdb.apiUrl}${path}`);
        for (const [name, value] of Object.entries(params)) {
            url.searchParams.set(name, String(value));
        }

        const token = await this.getToken();
        if (!token) {
            throw new Error("The access token for TMDB is missing");
        }
        for (let attempt = 1; ; attempt++) {
            const response = await this.request(url, token);
            if (response.ok) {
                return (await response.json()) as T;
            }
            if (response.status === 404) {
                return null;
            }
            if (response.status !== 429 || attempt === MAX_ATTEMPTS) {
                throw new Error(`TMDB responded with ${response.status} for ${path}`);
            }
            await sleep((Number(response.headers.get("retry-after")) || DEFAULT_RETRY_SECONDS) * 1000);
        }
    }

    private request(url: URL, token: string): Promise<Response> {
        return fetch(url, {
            headers: { authorization: `Bearer ${token}`, accept: "application/json" },
            signal: AbortSignal.timeout(TIMEOUT_MS),
        });
    }

    private async getToken(): Promise<string | null | undefined> {
        return (await this.settingsService.get()).tmdbAccessToken;
    }
}

/** Leaves out other languages, because popular titles have hundreds of images in them. */
function mapUsedImages(images: TmdbImage[], { original_language }: TmdbTitle): TitleImage[] {
    const usedLanguages: (string | null)[] = [null, original_language, ...languages];
    return images.map(mapImage).filter(({ language }) => usedLanguages.includes(language));
}

function mapImage({ file_path, iso_639_1, width, height }: TmdbImage): TitleImage {
    return { path: file_path, language: iso_639_1 === NO_LANGUAGE ? null : iso_639_1, width, height };
}

function mapLanguages<T>(callback: (language: Language) => T): Record<Language, T> {
    return { [Language.de]: callback(Language.de), [Language.en]: callback(Language.en) };
}

function getImdbId({ external_ids }: TmdbTitle): string | null {
    const imdbId = external_ids?.imdb_id;
    return imdbId && IMDB_ID.test(imdbId) ? imdbId : null;
}

/** Without votes, TMDB returns 0 as the rating. */
function getRating({ vote_average, vote_count }: TmdbTitle): LoadedRating | null {
    return vote_average && vote_count ? { source: RatingSource.tmdb, value: vote_average, scale: 10, voteCount: vote_count } : null;
}

/** The blob storage and imgproxy only handle pixel images. TMDB also offers every SVG as a PNG with the same name. */
function getUsableLogos(logos: TmdbImage[] = []): TmdbImage[] {
    return logos.filter(({ height }) => height > 0).map((logo) => ({ ...logo, file_path: logo.file_path.replace(/\.svg$/, ".png") }));
}

/** The image shows the name of the title, so one in another language only fits if the name is the same. */
function pickImageWithName(images: TmdbImage[], language: Language, getName: (language: Language) => string | null): TmdbImage | undefined {
    const fittingLanguages = [language, ...languages.filter((other) => other !== language && isSameName(getName(other), getName(language)))];
    return fittingLanguages
        .map((fittingLanguage) => images.find((image) => image.iso_639_1 === fittingLanguage))
        .find((image) => image !== undefined);
}

function parseYear(date: string | null | undefined): number | null {
    return date ? Number(date.slice(0, 4)) : null;
}
