import { EntityManager, ref } from "@mikro-orm/postgresql";
import { Injectable, Logger } from "@nestjs/common";
import type { WriteTaskLog } from "@src/tasks/task-log";

import { AnimeListService } from "../anime/anime-list.service";
import { findAnimePlace, placeAnimeEpisodes } from "../anime/anime-names";
import { Episode } from "../entities/episode.entity";
import { EpisodeTranslation } from "../entities/episode-translation.entity";
import {
    Language,
    languages,
    LibraryType,
    MatchSource,
    MetadataStatus,
    NotFoundReason,
    RatingSource,
    TitleField,
    TitleImageType,
    TitleType,
} from "../entities/library.enums";
import { MediaFile } from "../entities/media-file.entity";
import { Season } from "../entities/season.entity";
import { type EpisodeOrder, type SeasonEpisodeCount, Title } from "../entities/title.entity";
import { TitleRating } from "../entities/title-rating.entity";
import { TitleTranslation } from "../entities/title-translation.entity";
import type { LoadedRating } from "../ratings/ratings-provider";
import { applyTranslation } from "../update-translations";
import { isUploadedImage } from "../uploaded-image";
import { createContinuousOrders, isFitting, pickEpisodeOrder, placeInOrder, placeOutsideOrder } from "./episode-order";
import { type MetadataCandidate, MetadataProvider, type TitleImage, type TitleImages, type TitleLogo, type TitleMetadata } from "./metadata-provider";
import { moveEpisodeData } from "./move-episode-data";
import { getNotFoundReason, pickBestMatch } from "./pick-best-match";
import { placeCombinedFiles } from "./place-combined-files";
import { type EpisodePlace, hasContinuousNumbers, placeEpisodes } from "./place-episodes";
import { type NumberedSeason, type SplitSeason, splitSeasons } from "./split-seasons";

/** Season and episodes of the files with the numbers of the metadata source */
type FileNumbers = Map<MediaFile, { season?: number | null; episodes: number[] }>;

type SearchResult = Partial<Match> & { notFoundReason?: NotFoundReason };

interface Match {
    metadataId: string;
    source: MatchSource;
}

@Injectable()
export class TitleMetadataService {
    private readonly logger = new Logger(TitleMetadataService.name);

    constructor(
        private readonly entityManager: EntityManager,
        private readonly metadataProvider: MetadataProvider,
        private readonly animeListService: AnimeListService,
    ) {}

    /** Assigns the files of the title to episodes and optionally loads its metadata. Errors of the metadata source are only logged. */
    async refresh(titleId: string, { loadMetadata, log }: { loadMetadata: boolean; log?: WriteTaskLog }): Promise<void> {
        const em = this.entityManager.fork();
        const title = await em.findOne(Title, titleId, {
            populate: [
                "library",
                "translations",
                "ratings",
                "seasons.episodes.translations",
                "seasons.episodes.files",
                "files.episodes.season",
                "files.episodes.translations",
            ],
        });
        if (!title) {
            return;
        }

        const previousImdbId = title.imdbId;
        const shouldLoad = loadMetadata && (await this.metadataProvider.isConfigured());
        const hasLoaded = shouldLoad && (await this.logErrors(title, () => this.loadTitle(em, title), log));
        if (title.metadataStatus !== MetadataStatus.matched) {
            for (const episode of title.seasons.getItems().flatMap((season) => season.episodes.getItems())) {
                episode.isInMetadataSource = false;
            }
        }
        const isMatched = hasLoaded && title.metadataStatus === MetadataStatus.matched;
        const numbers = await this.getNumbers(title);
        const hasLoadedSeasons = isMatched && (await this.logErrors(title, () => this.loadSeasons(em, title, numbers), log));
        // The length and the date of the episodes decide which files contain several ones
        await this.placeFiles(em, title, numbers);
        await em.flush();
        if (previousImdbId && previousImdbId !== title.imdbId) {
            await em.nativeDelete(TitleRating, { title, source: { $ne: RatingSource.tmdb } });
        }

        if (shouldLoad && title.metadataStatus === MetadataStatus.matched) {
            // Without a date, the next scan loads the metadata again
            title.metadataLoadedAt = hasLoadedSeasons ? new Date() : null;
            await em.flush();
            if (hasLoadedSeasons) {
                log?.("metadataLoaded", { title: getLogName(title) });
            }
        } else if (hasLoaded) {
            log?.("metadataNotFound", { title: getLogName(title) });
        }
    }

    async match(title: Title, metadataId: string): Promise<void> {
        const em = this.entityManager.fork();
        const isOtherEntry = metadataId !== title.metadataId;
        if (isOtherEntry) {
            await resetChosenImages(em, title);
        }
        await em.nativeUpdate(
            Title,
            { id: title.id },
            {
                metadataId,
                matchSource: MatchSource.manual,
                isMatchOutdated: false,
                metadataStatus: MetadataStatus.pending,
                metadataLoadedAt: null,
                // Images and ratings of the previous entry don't fit anymore
                ...(isOtherEntry && {
                    episodeOrder: null,
                    imdbId: null,
                    ratingsLoadedAt: null,
                    lockedImages: getUploadedImages(title),
                }),
            },
        );
        if (isOtherEntry) {
            // After the update, so that a running task does not save them again
            await em.nativeDelete(TitleRating, { title: title.id });
        }
        await this.refresh(title.id, { loadMetadata: true });
    }

    /** The next refresh searches for an entry as for a new title. Only manual changes and uploaded images stay. */
    async removeMatch(titleId: string): Promise<void> {
        const em = this.entityManager.fork();
        const title = await em.findOneOrFail(Title, titleId, { populate: ["translations", "ratings", "seasons.episodes.translations"] });
        title.lockedImages = getUploadedImages(title);
        resetLoadedImages(title);
        clearMetadata(title);
        em.assign(title, {
            metadataId: null,
            matchSource: null,
            isMatchOutdated: true,
            metadataStatus: MetadataStatus.pending,
            metadataLoadedAt: null,
            ratingsLoadedAt: null,
            imdbId: null,
        });
        em.remove(title.ratings.getItems());
        await em.flush();
    }

    /** Assigns another entry after a scan has found it with the path. The next refresh loads its metadata. */
    async changeEntry(em: EntityManager, title: Title, { metadataId, source }: Match): Promise<void> {
        title.isMatchOutdated = false;
        title.matchSource = source;
        if (title.metadataId === metadataId) {
            return;
        }
        if (title.metadataId) {
            await resetChosenImages(em, title);
            title.lockedImages = getUploadedImages(title);
        }
        title.metadataId = metadataId;
        title.episodeOrder = null;
        title.metadataStatus = MetadataStatus.pending;
        title.metadataLoadedAt = null;
    }

    private async search(
        { type, name, year }: { type: TitleType; name: string; year?: number | null },
        language: Language,
    ): Promise<MetadataCandidate[]> {
        return type === TitleType.movie
            ? this.metadataProvider.searchMovies({ name, year, language })
            : this.metadataProvider.searchSeries({ name, year, language });
    }

    /** Returns `null` if the title has no entry in the metadata source. */
    async getImages(title: Title, type: TitleImageType): Promise<TitleImage[] | null> {
        const images = await this.loadImages(title);
        return images && (type === TitleImageType.poster ? images.posters : images.backdrops);
    }

    /** Returns `null` if the title has no entry in the metadata source. */
    async getLogos(title: Title): Promise<TitleImage[] | null> {
        return (await this.loadImages(title))?.logos ?? null;
    }

    /** Returns `null` if the title has no entry in the metadata source. */
    async getThumbnails(title: Title): Promise<TitleImage[] | null> {
        const images = await this.loadImages(title);
        // Without text, the name of the title is missing
        return images && images.backdrops.filter(({ language }) => language !== null);
    }

    /** Returns the image that the metadata source uses for the title. */
    async getDefaultImagePath(title: Title, type: TitleImageType): Promise<string | null> {
        const metadata = await this.getCurrentMetadata(title);
        return (type === TitleImageType.poster ? metadata?.posterPath : metadata?.backdropPath) ?? null;
    }

    /** Returns one of the logos in the metadata source. */
    async getLogo(title: Title, path: string): Promise<TitleLogo> {
        const logo = (await this.getLogos(title))?.find((image) => image.path === path);
        if (!logo) {
            throw new Error("The metadata source has no such logo for the title");
        }
        return { path, aspectRatio: logo.width / logo.height };
    }

    /** Returns the logo that fits the name in the metadata source. */
    async getDefaultLogo(title: Title, language: Language): Promise<TitleLogo | null> {
        return (await this.getCurrentMetadata(title))?.logos[language] ?? null;
    }

    /** Returns the thumbnail that fits the name in the metadata source. */
    async getDefaultThumbnail(title: Title, language: Language): Promise<string | null> {
        return (await this.getCurrentMetadata(title))?.thumbnails[language] ?? null;
    }

    /** Returns `null` if the series has no entry in the metadata source. */
    async getSeasonPosters(season: Season): Promise<TitleImage[] | null> {
        const { metadataId } = await season.title.loadOrFail();
        return metadataId ? ((await this.metadataProvider.getSeasonPosters(metadataId, season.metadataNumber ?? season.number)) ?? []) : null;
    }

    /** Uses the poster of the metadata source, which scans can replace. */
    async resetSeasonPoster(season: Season): Promise<void> {
        const { metadataId } = await season.title.loadOrFail();
        const metadata = metadataId ? await this.metadataProvider.getSeason(metadataId, season.metadataNumber ?? season.number) : null;
        season.posterPath = metadata?.posterPath ?? null;
        season.isPosterLocked = false;
    }

    /** Returns `null` if the series has no entry in the metadata source. */
    async getEpisodeStills(episode: Episode): Promise<TitleImage[] | null> {
        const { metadataId, season, number } = await getPlace(episode);
        return metadataId ? ((await this.metadataProvider.getEpisodeStills(metadataId, season, number)) ?? []) : null;
    }

    /** Uses the scene image of the metadata source, which scans can replace. */
    async resetEpisodeStill(episode: Episode): Promise<void> {
        const { metadataId, season, number: metadataNumber } = await getPlace(episode);
        const metadata = metadataId ? await this.metadataProvider.getSeason(metadataId, season) : null;
        episode.stillPath = metadata?.episodes.find(({ number }) => number === metadataNumber)?.stillPath ?? null;
        episode.isStillLocked = false;
    }

    private async logErrors(title: Title, load: () => Promise<void>, log?: WriteTaskLog): Promise<boolean> {
        try {
            await load();
            return true;
        } catch (error) {
            this.logger.error(`Cannot load the metadata of title ${title.id}`, error);
            log?.("metadataFailed", { title: getLogName(title), error: error instanceof Error ? error.message : String(error) });
            if (title.metadataStatus !== MetadataStatus.matched) {
                title.metadataStatus = MetadataStatus.failed;
            }
            return false;
        }
    }

    private async loadTitle(em: EntityManager, title: Title): Promise<void> {
        let match = await this.getMatch(title);
        let metadata = match.metadataId ? await this.getMetadata(title.type, match.metadataId) : null;
        if (!metadata && match.source === MatchSource.anidb) {
            // The metadata source has deleted the entry, but the list still contains its ID
            match = await this.searchMatch(title);
            metadata = match.metadataId ? await this.getMetadata(title.type, match.metadataId) : null;
        }
        const { metadataId, source, notFoundReason } = match;
        // Not earlier, so that the next scan searches again after an error
        title.isMatchOutdated = false;
        if (!metadataId || !metadata) {
            title.metadataStatus = MetadataStatus.notFound;
            title.notFoundReason = metadataId ? NotFoundReason.missingEntry : notFoundReason;
            title.metadataId = null;
            title.matchSource = null;
            title.metadataLoadedAt = new Date();
            applyImdbId(title, null);
            applyRating(em, title, null);
            return;
        }

        const { translations, logos, thumbnails, genres, year, posterPath, backdropPath, imdbId, rating, ...values } = metadata;
        applyImdbId(title, imdbId);
        applyRating(em, title, rating);
        if (!title.lockedImages.includes(TitleImageType.poster)) {
            title.posterPath = posterPath;
        }
        if (!title.lockedImages.includes(TitleImageType.backdrop)) {
            title.backdropPath = backdropPath;
        }
        if (!title.lockedFields.includes(TitleField.genres)) {
            title.genres = genres;
        }
        if (!title.lockedFields.includes(TitleField.year)) {
            title.year = year ?? title.detectedYear;
        }
        em.assign(title, { ...values, metadataId, matchSource: source, metadataStatus: MetadataStatus.matched, notFoundReason: null });
        for (const language of languages) {
            const translation = getOrCreateTranslation(em, title, language);
            applyTranslation(translation, translations[language]);
            if (!translation.isLogoLocked) {
                translation.resetLogo(logos[language]);
            }
            if (!translation.isThumbnailLocked) {
                translation.resetThumbnail(thumbnails[language]);
            }
        }
    }

    private async loadImages({ type, metadataId }: Title): Promise<TitleImages | null> {
        if (!metadataId) {
            return null;
        }
        return type === TitleType.movie ? this.metadataProvider.getMovieImages(metadataId) : this.metadataProvider.getSeriesImages(metadataId);
    }

    /** Returns `null` if the title is not assigned to an entry. */
    private async getCurrentMetadata({ type, metadataId }: Title): Promise<TitleMetadata | null> {
        if (!metadataId) {
            return null;
        }
        const metadata = await this.getMetadata(type, metadataId);
        if (!metadata) {
            throw new Error("The title has no entry in the metadata source");
        }
        return metadata;
    }

    private getMetadata(type: TitleType, metadataId: string): Promise<TitleMetadata | null> {
        return type === TitleType.movie ? this.metadataProvider.getMovie(metadataId) : this.metadataProvider.getSeries(metadataId);
    }

    /** Only searches for titles without an entry. */
    private async getMatch(title: Title): Promise<SearchResult> {
        const { metadataId, matchSource } = title;
        return metadataId ? { metadataId, source: matchSource ?? undefined } : this.findMatch(title);
    }

    private async findMatch(title: Title): Promise<SearchResult> {
        const { type, detectedName: name, detectedYear: year } = title;
        const anime = (await title.library.loadOrFail()).type === LibraryType.anime ? await this.animeListService.find(name, year, type) : [];
        const animeIds = new Set(anime.map(({ metadataId }) => metadataId));
        if (animeIds.size === 1) {
            return { metadataId: anime[0].metadataId, source: MatchSource.anidb };
        }
        return this.searchMatch(title, animeIds);
    }

    /** Searches for the name in the metadata source. `animeIds` are the entries that AniDB knows with this name. */
    private async searchMatch(
        { type, detectedName: name, detectedYear: year }: Title,
        animeIds: ReadonlySet<string> = new Set(),
    ): Promise<SearchResult> {
        // The year in the file name can differ by one, for example because of a later release in another country
        const attempts = [...(year ? [year] : []), undefined].flatMap((searchYear) =>
            [Language.en, Language.de].map((language) => ({ searchYear, language })),
        );
        const allCandidates: MetadataCandidate[] = [];
        for (const { searchYear, language } of attempts) {
            const candidates = await this.search({ type, name, year: searchYear }, language);
            allCandidates.push(...candidates);
            // Several anime can have the same name, then the metadata source knows which one is the most popular
            const match = pickBestMatch(
                candidates.filter(({ id }) => animeIds.has(id)).map((candidate) => ({ ...candidate, name })),
                { name, year },
            );
            if (match) {
                return { metadataId: match.id, source: MatchSource.anidb };
            }
            const otherMatch = pickBestMatch(candidates, { name, year });
            if (otherMatch) {
                return { metadataId: otherMatch.id, source: MatchSource.search };
            }
        }
        return { notFoundReason: getNotFoundReason(allCandidates, { name }) };
    }

    /** Anime only get other numbers in the entry that AniDB assigns them to, so that an entry chosen by hand or by the path is never wrong. */
    private async getNumbers({ type, metadataId, files }: Title): Promise<FileNumbers> {
        const numbers: FileNumbers = new Map(
            files.getItems().map((file) => [file, { season: file.detectedSeason, episodes: file.detectedEpisodes }]),
        );
        const filesByAnime = Map.groupBy(files.getItems(), ({ animeKey, isAssignedManually }) => (isAssignedManually ? null : animeKey));
        for (const [animeKey, animeFiles] of filesByAnime) {
            const place = animeKey && metadataId ? findAnimePlace(await this.animeListService.findNames(animeKey, type), metadataId) : undefined;
            if (metadataId && place) {
                const parts = await this.animeListService.findParts(metadataId, type);
                const placed = placeAnimeEpisodes(
                    animeFiles.map((file) => ({ season: file.detectedSeason, episodes: file.detectedEpisodes })),
                    place,
                    parts,
                );
                animeFiles.forEach((file, index) => numbers.set(file, placed[index]));
            }
        }
        return numbers;
    }

    private async placeFiles(em: EntityManager, title: Title, numbers: FileNumbers): Promise<void> {
        if (title.type !== TitleType.series) {
            return;
        }

        const placesByFile = findPlaces(title, numbers);
        const moves = new Map<Episode, Episode>();
        for (const file of title.files) {
            const places = placesByFile.get(file) ?? [];
            const previous = file.episodes.getItems();
            const episodes = places.map((place) => getOrCreateEpisode(em, title, place));
            file.episodes.set(episodes);
            for (const [index, episode] of episodes.entries()) {
                if (previous[index] && previous[index] !== episode) {
                    moves.set(previous[index], episode);
                }
            }
        }
        const isUsed = (episode: Episode) => episode.isInMetadataSource || title.files.exists((file) => file.episodes.contains(episode));
        for (const [from, to] of moves) {
            const isOfOtherTitle = from.season.getEntity().title.id !== title.id;
            if (isOfOtherTitle && (await em.count(MediaFile, { episodes: from.id, title: { $ne: title.id } })) > 0) {
                continue;
            }
            if (isOfOtherTitle || !isUsed(from)) {
                await moveEpisodeData(em, from, to);
            }
            if (isOfOtherTitle && !from.isInMetadataSource) {
                em.remove(from);
            }
        }

        for (const season of title.seasons) {
            // Files that a scan has moved to another title still need their previous episodes, until that title is refreshed
            const unused = season.episodes.getItems().filter((episode) => !isUsed(episode) && episode.files.length === 0);
            removeEpisodes(em, unused);
            if (unused.length === season.episodes.length) {
                em.remove(season);
            }
        }
    }

    private async loadSeasons(em: EntityManager, title: Title, numbers: FileNumbers): Promise<void> {
        const { metadataId } = title;
        if (title.type !== TitleType.series || !metadataId) {
            return;
        }

        const loaded: NumberedSeason[] = [];
        for (const { season: number } of title.seasonEpisodeCounts) {
            const metadata = await this.metadataProvider.getSeason(metadataId, number);
            if (metadata?.episodes.length) {
                loaded.push({ ...metadata, number });
            }
        }
        const files = [...numbers.values()].flatMap(({ season, episodes }) =>
            season == null ? [] : episodes.map((episode) => ({ season, episode })),
        );
        const automatic = getAutomaticNumbers(numbers);
        const isContinuous = hasContinuousNumbers(
            automatic.map(([, fileNumbers]) => fileNumbers),
            countEpisodes(loaded),
            automatic.map(([file]) => getCurrentPlaces(title, file)),
        );
        const previousOrder = title.episodeOrder;
        title.episodeOrder = null;
        this.applySeasons(em, title, splitSeasons(loaded, isContinuous ? [] : files, getSeasonStarts(title)));
        const applyOrder = (order: EpisodeOrder) => {
            // The order contains the numbers of the metadata source
            this.applySeasons(em, title, splitSeasons(loaded, []));
            title.episodeOrder = order;
        };
        try {
            const order = await this.findEpisodeOrder(title, metadataId, numbers, loaded, previousOrder);
            if (order) {
                applyOrder(order);
            }
        } catch (error) {
            // Otherwise the files would get other episodes until the next scan
            if (previousOrder) {
                applyOrder(previousOrder);
            }
            throw error;
        }
    }

    /** Only requests other orders if files don't fit, so that nothing changes for all other titles. */
    private async findEpisodeOrder(
        title: Title,
        metadataId: string,
        numbers: FileNumbers,
        seasons: NumberedSeason[],
        previousOrder?: EpisodeOrder | null,
    ): Promise<EpisodeOrder | null> {
        const places = findPlaces(title, numbers);
        const automatic = getAutomaticNumbers(numbers);
        const applied = title.seasons
            .getItems()
            .flatMap((season) =>
                getKnownEpisodes(season).map(({ number, runtimeMinutes }) => ({ season: season.number, episode: number, runtimeMinutes })),
            );
        if (automatic.every(([file]) => isFitting(places.get(file) ?? [], file.durationMs, applied))) {
            return null;
        }

        const files = automatic.map(([{ durationMs }, { season, episodes }]) => ({ season, episodes, durationMs }));
        const lengths = seasons.flatMap(({ number: season, episodes }) =>
            episodes.map(({ number: episode, runtimeMinutes }) => ({ season, episode, runtimeMinutes })),
        );
        const assigned = title.files.getItems().flatMap((file) => (file.isAssignedManually ? (places.get(file) ?? []) : []));
        const orders = [...createContinuousOrders(files, lengths, assigned), ...(await this.metadataProvider.getEpisodeOrders(metadataId))];
        return pickEpisodeOrder(
            files,
            automatic.map(([file]) => places.get(file) ?? []),
            orders,
            lengths,
            previousOrder,
        );
    }

    private applySeasons(em: EntityManager, title: Title, seasons: SplitSeason[]): void {
        title.seasonEpisodeCounts = countEpisodes(seasons);
        for (const season of title.seasons) {
            const known = seasons.find(({ number }) => number === season.number)?.episodes ?? [];
            for (const episode of season.episodes) {
                episode.isInMetadataSource = known.some(({ number }) => number === episode.number);
            }
        }
        for (const season of seasons) {
            applySeasonMetadata(em, getOrCreateSeason(em, title, season.number), season);
        }
    }
}

export function getOrCreateTranslation(em: EntityManager, title: Title, language: Language): TitleTranslation {
    const existing = title.translations.getItems().find((translation) => translation.language === language);
    if (existing) {
        return existing;
    }
    const translation = em.create(TitleTranslation, { title: ref(title), language });
    title.translations.add(translation);
    return translation;
}

export function getOrCreateEpisodeTranslation(em: EntityManager, episode: Episode, language: Language): EpisodeTranslation {
    const existing = episode.translations.getItems().find((translation) => translation.language === language);
    if (existing) {
        return existing;
    }
    const translation = em.create(EpisodeTranslation, { episode: ref(episode), language });
    episode.translations.add(translation);
    return translation;
}

function countEpisodes(seasons: NumberedSeason[]): SeasonEpisodeCount[] {
    return seasons.map(({ number, episodes }) => ({ season: number, episodes: episodes.length, firstNumber: episodes.at(0)?.number }));
}

/** Without manual assignments, because they always mean the seasons that Kodiac shows. */
function getAutomaticNumbers(numbers: FileNumbers) {
    return [...numbers].filter(([{ isAssignedManually }]) => !isAssignedManually);
}

function findPlaces(title: Title, numbers: FileNumbers): Map<MediaFile, EpisodePlace[]> {
    const places = new Map<MediaFile, EpisodePlace[]>();
    for (const [file, { season, episodes }] of numbers) {
        if (file.isAssignedManually) {
            places.set(
                file,
                episodes.map((episode) => ({ season: season ?? 1, episode })),
            );
        }
    }
    const automatic = getAutomaticNumbers(numbers);
    const placed = placeEpisodes(
        automatic.map(([, fileNumbers]) => fileNumbers),
        title.seasonEpisodeCounts,
        automatic.map(([file]) => getCurrentPlaces(title, file)),
    );
    const { episodeOrder } = title;
    automatic.forEach(([file], index) => places.set(file, placed[index]));
    if (episodeOrder) {
        for (const [index, [file, fileNumbers]] of automatic.entries()) {
            places.set(file, placeInOrder(fileNumbers, episodeOrder) ?? placeOutsideOrder(placed[index], episodeOrder, title.seasonEpisodeCounts));
        }
        return places;
    }
    const numbered = [...places].flatMap(([file, filePlaces]) => {
        const place = filePlaces.at(0);
        return place && !file.isAssignedManually
            ? [
                  {
                      file,
                      season: place.season,
                      path: file.path,
                      number: place.episode,
                      hasSeveralNumbers: filePlaces.length > 1,
                      durationMs: file.durationMs,
                  },
              ]
            : [];
    });
    const episodes = title.seasons.getItems().flatMap((season) =>
        getKnownEpisodes(season).map(({ number, airDate, runtimeMinutes, translations }) => ({
            season: season.number,
            number,
            airDate,
            runtimeMinutes,
            names: translations.getItems().flatMap(({ name }) => name ?? []),
        })),
    );
    const assignedFiles = new Map<number, number>();
    for (const { isAssignedManually, detectedSeason } of title.files) {
        if (isAssignedManually && detectedSeason != null) {
            assignedFiles.set(detectedSeason, (assignedFiles.get(detectedSeason) ?? 0) + 1);
        }
    }
    for (const [{ file }, filePlaces] of placeCombinedFiles(numbered, episodes, assignedFiles)) {
        places.set(file, filePlaces);
    }
    return places;
}

/** Returns nothing for episodes of another title, which a scan has moved the file from. */
function getCurrentPlaces(title: Title, file: MediaFile): EpisodePlace[] {
    return file.episodes.getItems().flatMap(({ season, number }) => {
        const { title: owner, number: seasonNumber } = season.getEntity();
        return owner.id === title.id ? [{ season: seasonNumber, episode: number }] : [];
    });
}

/** Returns where the seasons begin in the metadata source. */
function getSeasonStarts(title: Title): { metadataSeason: number; metadataNumber: number }[] {
    return title.seasons.getItems().flatMap((season) => {
        const [first] = getKnownEpisodes(season).toSorted((a, b) => a.number - b.number);
        return first?.metadataSeason != null && first.metadataNumber != null
            ? [{ metadataSeason: first.metadataSeason, metadataNumber: first.metadataNumber }]
            : [];
    });
}

/** Episodes that were just created are saved together with their translations, so these have to be removed as well. */
function removeEpisodes(em: EntityManager, episodes: Episode[]): void {
    for (const episode of episodes) {
        em.remove(episode.translations.getItems());
        em.remove(episode);
    }
}

function getKnownEpisodes(season: Season): Episode[] {
    return season.episodes.getItems().filter(({ isInMetadataSource }) => isInMetadataSource);
}

function getOrCreateEpisode(em: EntityManager, title: Title, place: { season: number; episode: number }): Episode {
    return getOrCreateSeasonEpisode(em, getOrCreateSeason(em, title, place.season), place.episode);
}

function getOrCreateSeason(em: EntityManager, title: Title, number: number): Season {
    const existing = title.seasons.getItems().find((season) => season.number === number);
    if (existing) {
        return existing;
    }
    const season = em.create(Season, { title: ref(title), number });
    title.seasons.add(season);
    return season;
}

function getOrCreateSeasonEpisode(em: EntityManager, season: Season, number: number): Episode {
    const existing = season.episodes.getItems().find((episode) => episode.number === number);
    if (existing) {
        return existing;
    }
    const episode = em.create(Episode, { season: ref(season), number });
    season.episodes.add(episode);
    return episode;
}

/** Also adds the episodes without a file, so that the admin can show what is missing. */
function applySeasonMetadata(em: EntityManager, season: Season, metadata: SplitSeason): void {
    if (!season.isPosterLocked) {
        season.posterPath = metadata.posterPath;
    }
    season.metadataNumber = metadata.metadataNumber;
    for (const episodeMetadata of metadata.episodes) {
        const episode = getOrCreateSeasonEpisode(em, season, episodeMetadata.number);
        em.assign(episode, {
            isInMetadataSource: true,
            metadataSeason: episodeMetadata.metadataSeason,
            metadataNumber: episodeMetadata.metadataNumber,
            airDate: episodeMetadata.airDate,
            runtimeMinutes: episodeMetadata.runtimeMinutes,
        });
        if (!episode.isStillLocked) {
            episode.stillPath = episodeMetadata.stillPath;
        }
        for (const language of languages) {
            applyTranslation(getOrCreateEpisodeTranslation(em, episode, language), episodeMetadata.translations[language]);
        }
    }
}

async function getPlace(episode: Episode): Promise<{ metadataId: string | null | undefined; season: number; number: number }> {
    const season = await episode.season.loadOrFail({ populate: ["title"] });
    return {
        metadataId: season.title.$.metadataId,
        season: episode.metadataSeason ?? season.number,
        number: episode.metadataNumber ?? episode.number,
    };
}

/** Ratings of the previous ID have to be deleted afterwards. */
function applyImdbId(title: Title, imdbId: string | null): void {
    if (imdbId !== (title.imdbId ?? null)) {
        title.imdbId = imdbId;
        title.ratingsLoadedAt = null;
    }
}

/** Replaces the rating of the metadata source. */
function applyRating(em: EntityManager, title: Title, rating: LoadedRating | null): void {
    const existing = title.ratings.getItems().find(({ source }) => source === RatingSource.tmdb);
    if (!rating) {
        if (existing) {
            em.remove(existing);
        }
    } else if (existing) {
        em.assign(existing, { ...rating, loadedAt: new Date() });
    } else {
        em.create(TitleRating, { ...rating, title: ref(title), loadedAt: new Date() });
    }
}

function getUploadedImages(title: Title): TitleImageType[] {
    return title.lockedImages.filter((type) => isUploadedImage(title.getImagePath(type)));
}

/** Does the same as `resetChosenImages` for a loaded title. */
function resetLoadedImages(title: Title): void {
    for (const season of title.seasons) {
        season.isPosterLocked &&= isUploadedImage(season.posterPath);
        for (const episode of season.episodes) {
            episode.isStillLocked &&= isUploadedImage(episode.stillPath);
        }
    }
    for (const translation of title.translations) {
        translation.isLogoLocked &&= isUploadedImage(translation.logoPath);
    }
}

/** Removes everything that comes from the metadata source. */
function clearMetadata(title: Title): void {
    const { lockedImages, lockedFields } = title;
    title.posterPath = lockedImages.includes(TitleImageType.poster) ? title.posterPath : null;
    title.backdropPath = lockedImages.includes(TitleImageType.backdrop) ? title.backdropPath : null;
    title.genres = lockedFields.includes(TitleField.genres) ? title.genres : [];
    title.year = lockedFields.includes(TitleField.year) ? title.year : title.detectedYear;
    title.originalName = null;
    title.runtimeMinutes = null;
    title.seasonEpisodeCounts = [];
    title.episodeOrder = null;
    for (const translation of title.translations) {
        applyTranslation(translation, { name: null, overview: null });
        if (!translation.isLogoLocked) {
            translation.resetLogo(null);
        }
    }
    for (const season of title.seasons) {
        season.posterPath = season.isPosterLocked ? season.posterPath : null;
        for (const episode of season.episodes) {
            episode.stillPath = episode.isStillLocked ? episode.stillPath : null;
            episode.airDate = null;
            episode.runtimeMinutes = null;
            for (const translation of episode.translations) {
                applyTranslation(translation, { name: null, overview: null });
            }
        }
    }
}

/** Chosen images of the previous entry don't fit anymore, uploaded ones stay. */
async function resetChosenImages(em: EntityManager, title: Title): Promise<void> {
    for (const season of await em.find(Season, { title, isPosterLocked: true })) {
        season.isPosterLocked = isUploadedImage(season.posterPath);
    }
    for (const episode of await em.find(Episode, { season: { title }, isStillLocked: true })) {
        episode.isStillLocked = isUploadedImage(episode.stillPath);
    }
    for (const translation of await em.find(TitleTranslation, { title, $or: [{ isLogoLocked: true }, { isThumbnailLocked: true }] })) {
        translation.isLogoLocked &&= isUploadedImage(translation.logoPath);
        translation.isThumbnailLocked &&= isUploadedImage(translation.thumbnailPath);
    }
    await em.flush();
}

function getLogName({ detectedName, detectedYear }: Title): string {
    return detectedYear ? `${detectedName} (${detectedYear})` : detectedName;
}
