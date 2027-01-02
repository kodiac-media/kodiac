import { raw } from "@mikro-orm/postgresql";
import { WATCHED_RATIO } from "@src/playback/playback-progress";
import { DEFAULT_VIEWER_ID } from "@src/playback/viewer-id.decorator";

/** Column of `PlaybackState` */
type WatchableColumn = "title" | "episode";

/** SQL for the episodes that are items. A file with several episodes is one item, like in the other clients. */
export const getPlayableEpisodeSql = (episode: string) => `exists (
    select 1 from "MediaFile_episodes" as fe join "MediaFile" as f on f."id" = fe."mediaFile"
    where fe."episode" = ${episode}."id" and f."problem" is null and not exists (
        select 1 from "MediaFile_episodes" as oe join "Episode" as o on o."id" = oe."episode"
        where oe."mediaFile" = f."id" and o."season" = ${episode}."season" and o."number" < ${episode}."number"
    )
)`;

const getWatchedSql = (column: WatchableColumn, item: string) =>
    `exists (select 1 from "PlaybackState" as ps where ps."${column}" = ${item}."id" and ps."viewerId" = '${DEFAULT_VIEWER_ID}' and ps."isWatched")`;

export const playableEpisode = () => raw((alias) => getPlayableEpisodeSql(alias));

export const isWatched = (column: WatchableColumn) => raw((alias) => getWatchedSql(column, alias));

/** A series is watched when nothing is left. */
export const isTitleWatched = () =>
    raw(
        (alias) => `(case when ${alias}."type" = 'movie' then ${getWatchedSql("title", alias)} else not exists (
            select 1 from "Episode" as e join "Season" as s on s."id" = e."season"
            where s."title" = ${alias}."id" and ${getPlayableEpisodeSql("e")} and not ${getWatchedSql("episode", "e")}
        ) end)`,
    );

const getStartedSql = (state: string) => `(${state}."positionMs" > 0 and ${state}."positionMs" < ${state}."durationMs" * ${WATCHED_RATIO})`;

/** For states that are not finished. Matches `hasReachedEnd`. */
export const isStateStarted = () => raw((alias) => getStartedSql(alias));

export const isStarted = (column: WatchableColumn) =>
    raw(
        (alias) =>
            `exists (select 1 from "PlaybackState" as ps where ps."${column}" = ${alias}."id" and ps."viewerId" = '${DEFAULT_VIEWER_ID}' and ${getStartedSql("ps")})`,
    );
