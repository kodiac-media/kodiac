import { EntityManager } from "@mikro-orm/postgresql";
import { Injectable } from "@nestjs/common";
import { Episode } from "@src/library/entities/episode.entity";
import { TitleType } from "@src/library/entities/library.enums";
import { MediaFile } from "@src/library/entities/media-file.entity";
import { Title } from "@src/library/entities/title.entity";
import type { PlaybackState } from "@src/playback/entities/playback-state.entity";
import { PlaybackStateService } from "@src/playback/playback-state.service";
import { DEFAULT_VIEWER_ID } from "@src/playback/viewer-id.decorator";

import { fromJellyfinId } from "./ids";
import { type JellyfinItem, toTicks } from "./jellyfin-item.mapper";
import { getPlayableEpisodeSql, playableEpisode } from "./watch-conditions";

const PERCENT = 100;

interface EpisodeCount {
    id: string;
    total: number;
    watched: number;
}

/** The progress belongs to the default viewer, because Kodiac has no other ones yet. */
@Injectable()
export class JellyfinUserDataService {
    constructor(
        private readonly entityManager: EntityManager,
        private readonly playbackStateService: PlaybackStateService,
    ) {}

    /** Adds what the viewer has watched. */
    async addTo(items: JellyfinItem[]): Promise<JellyfinItem[]> {
        const getIds = (...types: string[]) => items.filter(({ Type }) => types.includes(Type)).map(({ Id }) => fromJellyfinId(Id) ?? Id);
        const [states, seasons, series] = await Promise.all([
            this.playbackStateService.find(DEFAULT_VIEWER_ID, getIds("Movie", "Episode")),
            this.countEpisodes("season", getIds("Season")),
            this.countEpisodes("title", getIds("Series")),
        ]);
        const stateById = new Map(states.map((state) => [state.itemId, state]));
        const countById = new Map([...seasons, ...series].map((count) => [count.id, count]));
        return items.map((item) => {
            const id = fromJellyfinId(item.Id) ?? item.Id;
            return { ...item, UserData: { ...getProgress(stateById.get(id)), ...getCount(countById.get(id)), ...getIdentity(item.Id) } };
        });
    }

    /** Marks a movie, an episode or all episodes of a season or series. Returns `false` if there is nothing with this ID. */
    async setWatched(id: string, isWatched: boolean): Promise<boolean> {
        const movie = await this.entityManager.findOne(Title, { id, type: TitleType.movie });
        const episodes = movie
            ? []
            : await this.entityManager.find(
                  Episode,
                  { $or: [{ id }, { season: { id } }, { season: { title: id } }], [playableEpisode()]: true },
                  { orderBy: [{ season: { number: "asc" } }, { number: "asc" }], populate: ["files", "season"] },
              );
        if (!movie && episodes.length === 0) {
            return false;
        }
        const movieFile = movie && (await this.entityManager.findOne(MediaFile, { title: movie, problem: null }, { orderBy: { path: "asc" } }));
        const isSpecial = (episode: Episode) => episode.season.getEntity().number === 0;
        const items = movie
            ? [{ itemId: movie.id, durationMs: movieFile?.durationMs || 1 }]
            : // The series continues after the last one, and specials don't belong to the order
              [...episodes.filter(isSpecial), ...episodes.filter((episode) => !isSpecial(episode))].map((episode) => ({
                  itemId: episode.id,
                  durationMs: episode.files.getItems().find(({ problem }) => !problem)?.durationMs || 1,
              }));
        await this.playbackStateService.setWatched(DEFAULT_VIEWER_ID, items, isWatched);
        return true;
    }

    private async countEpisodes(column: "season" | "title", ids: string[]): Promise<EpisodeCount[]> {
        if (ids.length === 0) {
            return [];
        }
        const group = column === "season" ? `s."id"` : `s."title"`;
        return this.entityManager.execute<EpisodeCount[]>(
            `select ${group} as "id", count(*)::int as "total", count(ps."id")::int as "watched"
            from "Episode" as e join "Season" as s on s."id" = e."season"
            left join "PlaybackState" as ps on ps."episode" = e."id" and ps."viewerId" = ? and ps."isWatched"
            where ${group} in (${ids.map(() => "?").join(",")}) and ${getPlayableEpisodeSql("e")} group by 1`,
            [DEFAULT_VIEWER_ID, ...ids],
        );
    }
}

function getIdentity(itemId: string) {
    return { IsFavorite: false, Key: itemId, ItemId: itemId };
}

function getProgress(state: PlaybackState | undefined) {
    return {
        PlaybackPositionTicks: toTicks(state?.resumePositionMs ?? 0),
        PlayedPercentage: state?.resumePositionMs ? (state.resumePositionMs / state.durationMs) * PERCENT : undefined,
        PlayCount: state?.isWatched ? 1 : 0,
        Played: state?.isWatched ?? false,
        LastPlayedDate: state?.lastWatchedAt,
    };
}

function getCount(count: EpisodeCount | undefined) {
    return count
        ? {
              UnplayedItemCount: count.total - count.watched,
              Played: count.total === count.watched,
              PlayedPercentage: (count.watched / count.total) * PERCENT,
          }
        : {};
}
