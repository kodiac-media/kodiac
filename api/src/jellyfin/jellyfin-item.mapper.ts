import { Injectable } from "@nestjs/common";
import type { Episode } from "@src/library/entities/episode.entity";
import type { Library } from "@src/library/entities/library.entity";
import { type Language, Language as Languages, LibraryType, RatingSource, TitleType } from "@src/library/entities/library.enums";
import type { MediaFile } from "@src/library/entities/media-file.entity";
import type { Season } from "@src/library/entities/season.entity";
import type { Title } from "@src/library/entities/title.entity";
import { getEpisodesInFile } from "@src/library/episodes-in-file";
import { getTitleLogo } from "@src/library/get-title-logo";

import { getGenreItem } from "./genres";
import { toJellyfinId } from "./ids";
import { JellyfinIdentityService } from "./jellyfin-identity.service";

const TICKS_PER_MS = 10_000;
const MINUTE_MS = 60_000;
const POSTER_ASPECT_RATIO = 2 / 3;
const STILL_ASPECT_RATIO = 16 / 9;

/** Apps treat libraries with movies and series like folders. */
const collectionTypes: Partial<Record<LibraryType, string>> = { [LibraryType.movies]: "movies", [LibraryType.series]: "tvshows" };

const seasonNames: Record<Language, { season: string; specials: string }> = {
    de: { season: "Staffel", specials: "Specials" },
    en: { season: "Season", specials: "Specials" },
};

export type JellyfinItem = Record<string, unknown> & { Id: string; Type: string };

export function toTicks(milliseconds: number): number {
    return Math.round(milliseconds) * TICKS_PER_MS;
}

export function fromTicks(ticks: number): number {
    return Math.round(ticks / TICKS_PER_MS);
}

/** Describes titles, seasons and episodes the way Jellyfin does. Expects that the translations and ratings are loaded. */
@Injectable()
export class JellyfinItemMapper {
    constructor(private readonly identityService: JellyfinIdentityService) {}

    mapLibrary(library: Library, banner: Title | null): JellyfinItem {
        return {
            ...this.getBase(library.id, "CollectionFolder"),
            Name: library.name,
            IsFolder: true,
            CollectionType: collectionTypes[library.type],
            DateCreated: library.createdAt,
            ImageTags: banner?.backdropPath ? { Primary: this.identityService.createImageTag(library.id, banner.backdropPath) } : {},
            BackdropImageTags: [],
            PrimaryImageAspectRatio: STILL_ASPECT_RATIO,
        };
    }

    mapTitle(title: Title, language: Language, file?: MediaFile): JellyfinItem {
        const isMovie = title.type === TitleType.movie;
        const rating = title.ratings.getItems().find(({ source }) => source === RatingSource.tmdb);
        const runtimeMs = file?.durationMs ?? (title.runtimeMinutes && title.runtimeMinutes * MINUTE_MS);
        const logo = getTitleLogo(title.translations.getItems(), language);
        const name = getName(title, language);
        return {
            ...this.getBase(title.id, isMovie ? "Movie" : "Series"),
            Name: name,
            OriginalTitle: title.originalName ?? undefined,
            SortName: title.sortName || name,
            Overview: getText(title.translations.getItems(), "overview", language),
            IsFolder: !isMovie,
            MediaType: isMovie ? "Video" : "Unknown",
            ParentId: toJellyfinId(title.library.id),
            DateCreated: title.createdAt,
            ProductionYear: title.year ?? title.detectedYear ?? undefined,
            CommunityRating: rating?.value,
            Genres: title.genres.map((genre) => getGenreItem(genre).Name),
            GenreItems: title.genres.map(getGenreItem),
            ProviderIds: title.imdbId ? { Imdb: title.imdbId } : {},
            RunTimeTicks: runtimeMs ? toTicks(runtimeMs) : undefined,
            ImageTags: {
                ...(title.posterPath ? { Primary: this.identityService.createImageTag(title.id, title.posterPath) } : {}),
                ...(logo ? { Logo: this.identityService.createImageTag(title.id, logo.path) } : {}),
            },
            BackdropImageTags: title.backdropPath ? [this.identityService.createImageTag(title.id, title.backdropPath)] : [],
            PrimaryImageAspectRatio: POSTER_ASPECT_RATIO,
        };
    }

    mapSeason(season: Season, title: Title, language: Language): JellyfinItem {
        const posterPath = season.posterPath || title.posterPath;
        return {
            ...this.getBase(season.id, "Season"),
            ...this.getSeriesFields(title, language),
            Name: getSeasonName(season.number, language),
            IndexNumber: season.number,
            IsFolder: true,
            MediaType: "Unknown",
            ParentId: toJellyfinId(title.id),
            ImageTags: posterPath ? { Primary: this.identityService.createImageTag(season.id, posterPath) } : {},
            BackdropImageTags: [],
            PrimaryImageAspectRatio: POSTER_ASPECT_RATIO,
        };
    }

    /** Expects that the season, its title, the files and their episodes are loaded. */
    mapEpisode(episode: Episode, language: Language): JellyfinItem {
        const season = episode.season.getEntity();
        const title = season.title.getEntity();
        const files = episode.files.getItems().filter(({ problem }) => !problem);
        const lastEpisode = getEpisodesInFile(episode, files).at(-1);
        const runtimeMs = files.at(0)?.durationMs ?? (episode.runtimeMinutes && episode.runtimeMinutes * MINUTE_MS);
        return {
            ...this.getBase(episode.id, "Episode"),
            ...this.getSeriesFields(title, language),
            // Apps show no number without a name
            Name:
                getText(episode.translations.getItems(), "name", language) ?? `${language === Languages.de ? "Folge" : "Episode"} ${episode.number}`,
            Overview: getText(episode.translations.getItems(), "overview", language),
            IndexNumber: episode.number,
            IndexNumberEnd: lastEpisode && lastEpisode.number > episode.number ? lastEpisode.number : undefined,
            ParentIndexNumber: season.number,
            IsFolder: false,
            MediaType: "Video",
            ParentId: toJellyfinId(season.id),
            SeasonId: toJellyfinId(season.id),
            SeasonName: getSeasonName(season.number, language),
            PremiereDate: episode.airDate ? `${episode.airDate}T00:00:00.000Z` : undefined,
            DateCreated: files.at(0)?.createdAt,
            RunTimeTicks: runtimeMs ? toTicks(runtimeMs) : undefined,
            ImageTags: episode.stillPath ? { Primary: this.identityService.createImageTag(episode.id, episode.stillPath) } : {},
            BackdropImageTags: [],
            PrimaryImageAspectRatio: STILL_ASPECT_RATIO,
        };
    }

    private getBase(id: string, type: string) {
        return { Id: toJellyfinId(id), Type: type, ServerId: this.identityService.serverId, LocationType: "FileSystem" };
    }

    private getSeriesFields(title: Title, language: Language) {
        return {
            SeriesId: toJellyfinId(title.id),
            SeriesName: getName(title, language),
            SeriesPrimaryImageTag: title.posterPath ? this.identityService.createImageTag(title.id, title.posterPath) : undefined,
            ...(title.backdropPath
                ? {
                      ParentBackdropItemId: toJellyfinId(title.id),
                      ParentBackdropImageTags: [this.identityService.createImageTag(title.id, title.backdropPath)],
                  }
                : {}),
        };
    }
}

type Text = "name" | "overview";

/** Falls back to English. */
function getText(
    translations: { language: Language; name?: string | null; overview?: string | null }[],
    field: Text,
    language: Language,
): string | undefined {
    const find = (wanted: Language) => translations.find((translation) => translation.language === wanted)?.[field];
    return find(language) || find(Languages.en) || undefined;
}

function getName(title: Title, language: Language): string {
    return getText(title.translations.getItems(), "name", language) ?? (title.originalName || title.detectedName);
}

function getSeasonName(number: number, language: Language): string {
    const { season, specials } = seasonNames[language];
    return number === 0 ? specials : `${season} ${number}`;
}
