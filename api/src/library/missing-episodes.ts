import type { Episode } from "./entities/episode.entity";

/** SQL condition for an episode `e` in a season `s`, the same as in `isMissing`. Missing specials don't count, because most people don't want them. */
export const countedMissingEpisodeSql = `s."number" > 0 and e."airDate" <= current_date
    and not exists (select 1 from "MediaFile_episodes" as me where me."episode" = e."id")`;

/** Episodes that have not aired yet are not missing. The files have to be loaded. */
export function isMissing({ airDate, files }: Pick<Episode, "airDate"> & { files: { length: number } }, now = new Date()): boolean {
    return files.length === 0 && Boolean(airDate) && String(airDate) <= now.toISOString().slice(0, 10);
}
