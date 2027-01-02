import { MAX_LENGTH_RATIO, MIN_LENGTH_DIFFERENCE } from "./metadata/episode-order";

/** Files with one of two parts of an episode are about half as long. */
const MIN_LENGTH_RATIO = 0.4;

const minutesSql = `f."durationMs" / 60000.0`;
// Nothing if the length of an episode is unknown
const expectedMinutesSql = `case when t."type" = 'movie' then nullif(t."runtimeMinutes", 0) else (
    select case when bool_and(e."runtimeMinutes" > 0) then sum(e."runtimeMinutes") end
    from "MediaFile_episodes" as me join "Episode" as e on e."id" = me."episode" where me."mediaFile" = f."id"
) end`;
// Most specials are not in the metadata source
const hasUnknownEpisodeSql = `exists (
    select 1 from "MediaFile_episodes" as me join "Episode" as e on e."id" = me."episode" join "Season" as s on s."id" = e."season"
    where me."mediaFile" = f."id" and s."number" > 0 and not e."isInMetadataSource"
)`;

// Loading fails if the metadata source has an error, so nobody knows whether it has the episodes of new files
const areEpisodesLoadedSql = `t."metadataLoadedAt" is not null`;
// The metadata source only has the length of the normal edition
const hasEditionSql = `t."type" = 'movie' and coalesce(f."manualEdition", f."detectedEdition", '') <> ''`;

/** SQL query for all files that do not fit to their movie or episode. `condition` can use the title `t` and the file `f`. */
export function getFileProblemsSql(condition: string): string {
    return `select p."id", p."reason", p."ignored" is not distinct from p."reason" as "isIgnored" from (
        select f."id", f."ignoredFileProblem" as "ignored", case
            when ${areEpisodesLoadedSql} and ${hasUnknownEpisodeSql} then 'unknownEpisode'
            when ${minutesSql} < x."expected" * ${MIN_LENGTH_RATIO} then 'tooShort'
            when ${minutesSql} > x."expected" * ${MAX_LENGTH_RATIO} and ${minutesSql} - x."expected" > ${MIN_LENGTH_DIFFERENCE}
                and not (${hasEditionSql}) then 'tooLong'
        end as "reason"
        from "MediaFile" as f join "Title" as t on t."id" = f."title" cross join lateral (select ${expectedMinutesSql} as "expected") as x
        where t."metadataStatus" = 'matched' and ${condition}
    ) as p where p."reason" is not null`;
}
