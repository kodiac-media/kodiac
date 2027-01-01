import { EntityManager, ref } from "@mikro-orm/postgresql";
import { Injectable, Logger } from "@nestjs/common";
import type { WriteTaskLog } from "@src/tasks/task-log";

import { Episode } from "../entities/episode.entity";
import { EpisodeTranslation } from "../entities/episode-translation.entity";
import { Language, languages, MetadataStatus, TitleField, TitleImageType, TitleType } from "../entities/library.enums";
import { Season } from "../entities/season.entity";
import { Title } from "../entities/title.entity";
import { TitleTranslation } from "../entities/title-translation.entity";
import { applyTranslation } from "../update-translations";
import { isUploadedImage } from "../uploaded-image";
import { type MetadataCandidate, MetadataProvider, type SeasonMetadata, type TitleImage, type TitleMetadata } from "./metadata-provider";
import { pickBestMatch } from "./pick-best-match";
import { placeEpisode } from "./place-episodes";

@Injectable()
export class TitleMetadataService {
    private readonly logger = new Logger(TitleMetadataService.name);

    constructor(
        private readonly entityManager: EntityManager,
        private readonly metadataProvider: MetadataProvider,
    ) {}

    /** Assigns the files of the title to episodes and optionally loads its metadata. Errors of the metadata source are only logged. */
    async refresh(titleId: string, { loadMetadata, log }: { loadMetadata: boolean; log?: WriteTaskLog }): Promise<void> {
        const em = this.entityManager.fork();
        const title = await em.findOne(Title, titleId, {
            populate: ["translations", "seasons.episodes.translations", "seasons.episodes.files", "files.episodes"],
        });
        if (!title) {
            return;
        }

        const shouldLoad = loadMetadata && (await this.metadataProvider.isConfigured());
        const hasLoaded = shouldLoad && (await this.logErrors(title, () => this.loadTitle(em, title), log));
        if (title.metadataStatus !== MetadataStatus.matched) {
            for (const episode of title.seasons.getItems().flatMap((season) => season.episodes.getItems())) {
                episode.isInMetadataSource = false;
            }
        }
        this.placeFiles(em, title);
        await em.flush();

        if (hasLoaded && title.metadataStatus === MetadataStatus.matched) {
            const hasLoadedSeasons = await this.logErrors(title, () => this.loadSeasons(em, title), log);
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
        if (metadataId !== title.metadataId) {
            await resetChosenImages(em, title);
        }
        await em.nativeUpdate(
            Title,
            { id: title.id },
            {
                metadataId,
                metadataStatus: MetadataStatus.pending,
                metadataLoadedAt: null,
                // Images of the previous entry don't fit anymore
                ...(metadataId !== title.metadataId && {
                    lockedImages: title.lockedImages.filter((type) => isUploadedImage(title.getImagePath(type))),
                }),
            },
        );
        await this.refresh(title.id, { loadMetadata: true });
    }

    async search({ type, name, year }: { type: TitleType; name: string; year?: number | null }, language: Language): Promise<MetadataCandidate[]> {
        return type === TitleType.movie
            ? this.metadataProvider.searchMovies({ name, year, language })
            : this.metadataProvider.searchSeries({ name, year, language });
    }

    /** Returns `null` if the title has no entry in the metadata source. */
    async getImages({ type: titleType, metadataId }: Title, type: TitleImageType): Promise<TitleImage[] | null> {
        if (!metadataId) {
            return null;
        }
        const images =
            titleType === TitleType.movie
                ? await this.metadataProvider.getMovieImages(metadataId)
                : await this.metadataProvider.getSeriesImages(metadataId);
        return images && (type === TitleImageType.poster ? images.posters : images.backdrops);
    }

    /** Returns the image that the metadata source uses for the title. */
    async getDefaultImagePath({ type: titleType, metadataId }: Title, type: TitleImageType): Promise<string | null> {
        if (!metadataId) {
            return null;
        }
        const metadata = await this.getMetadata(titleType, metadataId);
        if (!metadata) {
            throw new Error("The title has no entry in the metadata source");
        }
        return type === TitleImageType.poster ? metadata.posterPath : metadata.backdropPath;
    }

    /** Returns `null` if the series has no entry in the metadata source. */
    async getSeasonPosters(season: Season): Promise<TitleImage[] | null> {
        const { metadataId } = await season.title.loadOrFail();
        return metadataId ? ((await this.metadataProvider.getSeasonPosters(metadataId, season.number)) ?? []) : null;
    }

    /** Uses the poster of the metadata source, which scans can replace. */
    async resetSeasonPoster(season: Season): Promise<void> {
        const { metadataId } = await season.title.loadOrFail();
        const metadata = metadataId ? await this.metadataProvider.getSeason(metadataId, season.number) : null;
        season.posterPath = metadata?.posterPath ?? null;
        season.isPosterLocked = false;
    }

    /** Returns `null` if the series has no entry in the metadata source. */
    async getEpisodeStills(episode: Episode): Promise<TitleImage[] | null> {
        const { metadataId, season } = await getPlace(episode);
        return metadataId ? ((await this.metadataProvider.getEpisodeStills(metadataId, season, episode.number)) ?? []) : null;
    }

    /** Uses the scene image of the metadata source, which scans can replace. */
    async resetEpisodeStill(episode: Episode): Promise<void> {
        const { metadataId, season } = await getPlace(episode);
        const metadata = metadataId ? await this.metadataProvider.getSeason(metadataId, season) : null;
        episode.stillPath = metadata?.episodes.find(({ number }) => number === episode.number)?.stillPath ?? null;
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
        const metadataId = title.metadataId ?? (await this.findMatch(title))?.id;
        const metadata = metadataId ? await this.getMetadata(title.type, metadataId) : null;
        if (!metadataId || !metadata) {
            title.metadataStatus = MetadataStatus.notFound;
            title.metadataId = null;
            title.metadataLoadedAt = new Date();
            return;
        }

        const { translations, genres, year, posterPath, backdropPath, ...values } = metadata;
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
        em.assign(title, { ...values, metadataId, metadataStatus: MetadataStatus.matched });
        for (const language of languages) {
            const translation = getOrCreateTranslation(em, title, language);
            applyTranslation(translation, translations[language]);
        }
    }

    private getMetadata(type: TitleType, metadataId: string): Promise<TitleMetadata | null> {
        return type === TitleType.movie ? this.metadataProvider.getMovie(metadataId) : this.metadataProvider.getSeries(metadataId);
    }

    private async findMatch({ type, detectedName: name, detectedYear: year }: Title): Promise<MetadataCandidate | undefined> {
        // The year in the file name can differ by one, for example because of a later release in another country
        const attempts = [...(year ? [year] : []), undefined].flatMap((searchYear) =>
            [Language.en, Language.de].map((language) => ({ searchYear, language })),
        );
        for (const { searchYear, language } of attempts) {
            const candidates = await this.search({ type, name, year: searchYear }, language);
            const match = pickBestMatch(candidates, { name, year });
            if (match) {
                return match;
            }
        }
        return undefined;
    }

    private placeFiles(em: EntityManager, title: Title): void {
        if (title.type !== TitleType.series) {
            return;
        }

        for (const file of title.files) {
            const episodes = file.detectedEpisodes.map((episode) => {
                const place = placeEpisode({ season: file.detectedSeason, episode }, title.seasonEpisodeCounts);
                return getOrCreateEpisode(em, title, place);
            });
            file.episodes.set(episodes);
        }

        for (const season of title.seasons) {
            const unused = season.episodes
                .getItems()
                .filter((episode) => !episode.isInMetadataSource && !title.files.exists((file) => file.episodes.contains(episode)));
            if (unused.length === season.episodes.length) {
                em.remove(season);
            } else {
                em.remove(unused);
            }
        }
    }

    private async loadSeasons(em: EntityManager, title: Title): Promise<void> {
        const { metadataId } = title;
        if (title.type !== TitleType.series || !metadataId) {
            return;
        }

        const seasons: Season[] = await em.find(Season, { title }, { populate: ["episodes.translations", "episodes.files"] });
        const numbers = new Set([...title.seasonEpisodeCounts, ...seasons.map(({ number }) => ({ season: number }))].map(({ season }) => season));
        for (const number of numbers) {
            const metadata = await this.metadataProvider.getSeason(metadataId, number);
            let season = seasons.find((existing) => existing.number === number);
            if (!season && metadata?.episodes.length) {
                season = em.create(Season, { title: ref(title), number });
            }
            if (season) {
                applySeasonMetadata(em, season, metadata ?? { posterPath: null, episodes: [] });
            }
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

function getOrCreateEpisode(em: EntityManager, title: Title, place: { season: number; episode: number }): Episode {
    let season = title.seasons.getItems().find(({ number }) => number === place.season);
    if (!season) {
        season = em.create(Season, { title: ref(title), number: place.season });
        title.seasons.add(season);
    }

    return getOrCreateSeasonEpisode(em, season, place.episode);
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
function applySeasonMetadata(em: EntityManager, season: Season, metadata: SeasonMetadata): void {
    if (!season.isPosterLocked) {
        season.posterPath = metadata.posterPath;
    }
    const unknownEpisodes = season.episodes.getItems().filter((episode) => !metadata.episodes.some(({ number }) => number === episode.number));
    for (const episode of unknownEpisodes) {
        episode.isInMetadataSource = false;
        if (episode.files.length === 0) {
            em.remove(episode);
        }
    }
    if (metadata.episodes.length === 0 && unknownEpisodes.every(({ files }) => files.length === 0)) {
        em.remove(season);
        return;
    }

    for (const episodeMetadata of metadata.episodes) {
        const episode = getOrCreateSeasonEpisode(em, season, episodeMetadata.number);
        em.assign(episode, {
            isInMetadataSource: true,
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

async function getPlace(episode: Episode): Promise<{ metadataId: string | null | undefined; season: number }> {
    const season = await episode.season.loadOrFail({ populate: ["title"] });
    return { metadataId: season.title.$.metadataId, season: season.number };
}

/** Chosen images of the previous entry don't fit anymore, uploaded ones stay. */
async function resetChosenImages(em: EntityManager, title: Title): Promise<void> {
    for (const season of await em.find(Season, { title, isPosterLocked: true })) {
        season.isPosterLocked = isUploadedImage(season.posterPath);
    }
    for (const episode of await em.find(Episode, { season: { title }, isStillLocked: true })) {
        episode.isStillLocked = isUploadedImage(episode.stillPath);
    }
    await em.flush();
}

function getLogName({ detectedName, detectedYear }: Title): string {
    return detectedYear ? `${detectedName} (${detectedYear})` : detectedName;
}
