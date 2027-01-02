import { gqlArgsToMikroOrmQuery, gqlSortToMikroOrmOrderBy, SortDirection } from "@dextinity/cms-api";
import { EntityManager, type FilterQuery, type QueryOrderMap, raw } from "@mikro-orm/postgresql";
import { Injectable } from "@nestjs/common";
import { SettingsService } from "@src/settings/settings.service";
import DataLoader from "dataloader";

import type { FileProblem } from "./dto/file-problem.object";
import { type TitleSort, TitleSortField } from "./dto/title.sort";
import type { TitleFileSummary } from "./dto/title-file-summary.object";
import type { TitlesArgs } from "./dto/titles.args";
import type { Library } from "./entities/library.entity";
import { type FileProblemReason, type Genre, Language, LibraryType, type RatingSource, TitleBadge } from "./entities/library.enums";
import { MediaFile } from "./entities/media-file.entity";
import { DynamicRange } from "./entities/media-streams.object";
import { Title } from "./entities/title.entity";
import { getFileProblemsSql } from "./file-problems";
import { countedMissingEpisodeSql } from "./missing-episodes";
import { getWeightedRatingSql } from "./ratings/weighted-rating-sql";
import { TitleService } from "./title.service";
import { videoQualities, videoQualityRankSql } from "./video-quality";

const hasFileSql = `exists (select 1 from "MediaFile_episodes" as me where me."episode" = e."id")`;
const dynamicRange = `"videoStreams"->0->>'dynamicRange'`;

// Titles are sorted without them
const articles: Record<Language, string> = { de: "der|die|das|ein|eine", en: "the|a|an" };

// Badges only help if few titles have one, also right after the first scan of a library
const BADGE_SHARE = 0.1;
const MAX_RECENTLY_ADDED = 20;
const MIN_TOP_RATING = 7.5;

interface FileSummaryRow {
    title: string;
    count: number;
    size: string;
    qualityRank: number | null;
    dynamicRange: DynamicRange | null;
}

@Injectable()
export class TitleListService {
    // Without a cache, because the service lives longer than a request
    private readonly fileSummaryLoader = new DataLoader((titleIds: readonly string[]) => this.loadFileSummaries([...titleIds]), { cache: false });
    private readonly episodeCountLoader = new DataLoader((titleIds: readonly string[]) => this.countEpisodes([...titleIds], hasFileSql), {
        cache: false,
    });
    private readonly missingEpisodeCountLoader = new DataLoader(
        (titleIds: readonly string[]) => this.countEpisodes([...titleIds], countedMissingEpisodeSql),
        { cache: false },
    );
    private readonly badgeLoader = new DataLoader((titleIds: readonly string[]) => this.loadBadges([...titleIds]), { cache: false });

    constructor(
        private readonly entityManager: EntityManager,
        private readonly settingsService: SettingsService,
        private readonly titleService: TitleService,
    ) {}

    async findAndCount({
        search,
        filter,
        qualities: wantedQualities,
        genres,
        hasMissingEpisodes,
        hasFileProblems,
        isPlayable,
        withoutDuplicates,
        excludedIds,
        isAnime,
        language,
        sort,
        offset,
        limit,
    }: TitlesArgs): Promise<[Title[], number]> {
        const conditions = [gqlArgsToMikroOrmQuery({ filter }, this.entityManager.getMetadata(Title)) as FilterQuery<Title>];
        if (search) {
            conditions.push(this.titleService.getSearchQuery(search));
        }
        if (wantedQualities) {
            const bestQuality = raw((alias) => `(select max(${videoQualityRankSql}) from "MediaFile" where "title" = ${alias}."id")`);
            conditions.push({ [bestQuality]: { $in: wantedQualities.map((quality) => videoQualities.indexOf(quality)) } });
        }
        if (genres) {
            conditions.push({ genres: { $overlap: genres } });
        }
        if (hasMissingEpisodes !== undefined) {
            const isIncomplete = raw(
                (alias) =>
                    `exists (select 1 from "Episode" as e join "Season" as s on s."id" = e."season" where s."title" = ${alias}."id" and ${countedMissingEpisodeSql})`,
            );
            conditions.push({ [isIncomplete]: hasMissingEpisodes });
        }
        if (hasFileProblems !== undefined) {
            conditions.push({
                [raw((alias) => `exists (select 1 from (${getFileProblemsSql(`f."title" = ${alias}."id"`)}) as q where not q."isIgnored")`)]:
                    hasFileProblems,
            });
        }
        if (isPlayable !== undefined) {
            conditions.push({ [raw((alias) => getPlayableSql(alias))]: isPlayable });
        }
        if (isAnime !== undefined) {
            conditions.push({ library: { type: isAnime ? LibraryType.anime : { $ne: LibraryType.anime } } });
        }
        if (excludedIds?.length) {
            const isExcluded = raw(
                (alias) => `exists (select 1 from "Title" as x where x."id" = any(?::uuid[]) and ${getIdentitySql("x")} = ${getIdentitySql(alias)})`,
                [`{${excludedIds.join(",")}}`],
            );
            conditions.push({ [isExcluded]: false });
        }
        const { timeZone, mainRatingSource } = await this.settingsService.get();
        // Titles of the same scan can have the same values, and pages need a fixed order
        const orderBy = [...sort.flatMap((item) => getOrderBy(item, { language, search, timeZone, mainRatingSource })), { id: "asc" as const }];
        return this.entityManager.findAndCount(Title, withoutDuplicates ? this.getFirstTitles(conditions) : { $and: conditions }, {
            offset,
            limit,
            orderBy,
        });
    }

    /** Only compares titles that fit the conditions, otherwise they could leave out the remaining one. */
    private getFirstTitles(conditions: FilterQuery<Title>[]): FilterQuery<Title> {
        const identity = () => raw(getIdentitySql("t"));
        const ids = this.entityManager
            .createQueryBuilder(Title, "t")
            .select("id")
            .distinctOn(identity())
            .where({ $and: conditions })
            .orderBy([{ [identity()]: "asc" }, { createdAt: "asc" }, { id: "asc" }])
            .getKnexQuery();
        return { id: { $in: ids as unknown as string[] } };
    }

    async findWithBackdrop(library: Library, { search, language }: { search?: string; language: Language }): Promise<Title[]> {
        return this.entityManager.find(
            Title,
            { $and: [{ library, backdropPath: { $ne: null } }, ...(search ? [this.titleService.getSearchQuery(search)] : [])] },
            { orderBy: [getNameOrder(language, SortDirection.ASC), { id: "asc" }] },
        );
    }

    async getGenres(libraryId: string): Promise<Genre[]> {
        const rows = await this.entityManager.execute<{ genre: Genre }[]>(
            `select distinct unnest("genres") as "genre" from "Title" where "library" = ? order by "genre"`,
            [libraryId],
        );
        return rows.map(({ genre }) => genre);
    }

    async getFileSummary(title: Title): Promise<TitleFileSummary> {
        return this.fileSummaryLoader.load(title.id);
    }

    async getEpisodeCount(title: Title): Promise<number> {
        return this.episodeCountLoader.load(title.id);
    }

    async getMissingEpisodeCount(title: Title): Promise<number> {
        return this.missingEpisodeCountLoader.load(title.id);
    }

    async getFileProblems(title: Title): Promise<FileProblem[]> {
        const rows = await this.entityManager.execute<{ id: string; reason: FileProblemReason; isIgnored: boolean }[]>(
            getFileProblemsSql(`f."title" = ?`),
            [title.id],
        );
        const files = await this.entityManager.find(MediaFile, { id: { $in: rows.map(({ id }) => id) } }, { orderBy: { path: "asc" } });
        return files.flatMap((file) => rows.filter(({ id }) => id === file.id).map(({ reason, isIgnored }) => ({ file, reason, isIgnored })));
    }

    async getBadge(title: Title): Promise<TitleBadge | null> {
        return this.badgeLoader.load(title.id);
    }

    private async loadBadges(titleIds: string[]): Promise<(TitleBadge | null)[]> {
        const { mainRatingSource } = await this.settingsService.get();
        const weightedRating = getWeightedRatingSql("title", mainRatingSource);
        const rows = await this.entityManager.fork().execute<{ id: string; badge: TitleBadge | null }[]>(
            `select t."id", case
                when t."createdAt" > now() - interval '30 days' and t."newestRank" <= least(ceil(t."total" * ${BADGE_SHARE}), ${MAX_RECENTLY_ADDED})
                    then '${TitleBadge.recentlyAdded}'
                when exists (
                    select 1 from "MediaFile" as f join "MediaFile_episodes" as fe on fe."mediaFile" = f."id"
                    where f."title" = t."id" and f."problem" is null and f."createdAt" > now() - interval '14 days'
                        and f."createdAt" > t."createdAt" + interval '1 day'
                ) then '${TitleBadge.newEpisodes}'
                when t."rating" >= ${MIN_TOP_RATING} and t."ratingRank" <= ceil(t."total" * ${BADGE_SHARE}) then '${TitleBadge.topRated}'
            end as "badge"
            from (
                select "id", "createdAt", ${weightedRating} as "rating", count(*) over () as "total",
                    row_number() over (order by "createdAt" desc, "id") as "newestRank",
                    row_number() over (order by ${weightedRating} desc nulls last, "id") as "ratingRank"
                from "Title" as title
            ) as t where t."id" in (?)`,
            [titleIds],
        );
        return titleIds.map((id) => rows.find((row) => row.id === id)?.badge ?? null);
    }

    private async loadFileSummaries(titleIds: string[]): Promise<TitleFileSummary[]> {
        const em = this.entityManager.fork();
        const summaries = await em.execute<FileSummaryRow[]>(
            `select "title", count(*)::int as "count", sum("size") as "size", max(${videoQualityRankSql}) as "qualityRank",
                (array_agg(${dynamicRange} order by ${videoQualityRankSql} desc nulls last, ${dynamicRange} = 'sdr'))[1] as "dynamicRange"
            from "MediaFile" where "title" in (?) group by "title"`,
            [titleIds],
        );
        const languages = await em.execute<{ title: string; language: string }[]>(
            `select "title", "audio"->>'language' as "language" from "MediaFile", jsonb_array_elements("audioStreams") as "audio"
            where "title" in (?) and "audio"->>'language' is not null
            group by 1, 2 order by count(*) desc, 2`,
            [titleIds],
        );
        return titleIds.map((id) => {
            const summary = summaries.find(({ title }) => title === id);
            return {
                count: summary?.count ?? 0,
                size: Number(summary?.size ?? 0),
                quality: typeof summary?.qualityRank === "number" ? videoQualities[summary.qualityRank] : null,
                dynamicRange: summary?.dynamicRange ?? null,
                audioLanguages: languages.filter(({ title }) => title === id).map(({ language }) => language),
            };
        });
    }

    private async countEpisodes(titleIds: string[], condition: string): Promise<number[]> {
        const rows = await this.entityManager.fork().execute<{ title: string; count: number }[]>(
            `select s."title", count(*)::int as "count" from "Episode" as e
            join "Season" as s on s."id" = e."season" where s."title" in (?) and ${condition} group by s."title"`,
            [titleIds],
        );
        return titleIds.map((id) => rows.find(({ title }) => title === id)?.count ?? 0);
    }
}

/** Is the same for a movie or series in several libraries. Without an entry in the metadata source, the name from the path decides. */
export function getIdentitySql(alias: string): string {
    return `(${alias}."type" || case when ${alias}."metadataStatus" = 'matched' and ${alias}."metadataId" is not null then ':id:' || ${alias}."metadataId" else ':key:' || ${alias}."detectedKey" end)`;
}

export function getPlayableSql(alias: string): string {
    return `exists (select 1 from "MediaFile" as f where f."title" = ${alias}."id" and f."problem" is null
        and (${alias}."type" = 'movie' or exists (select 1 from "MediaFile_episodes" as fe where fe."mediaFile" = f."id")))`;
}

function getNameOrder(language: Language, direction: SortDirection): QueryOrderMap<Title> {
    const getName = (alias: string, wanted: Language) =>
        `(select nullif(regexp_replace("name", '^(${articles[wanted]})\\s+', '', 'i'), '')
        from "TitleTranslation" where "title" = ${alias}."id" and "language" = '${wanted}')`;
    // The same order of languages as in the field `name`
    const name = raw(
        (alias) =>
            `coalesce(${alias}."sortName", ${getName(alias, language)}, ${getName(alias, Language.en)}, ${alias}."originalName", ${alias}."detectedName") collate "und-x-icu"`,
    );
    return { [name]: getDirection(direction) };
}

/** The lower, the better the best name in any language fits the search. Articles at the start of a name don't count. */
function getSearchRankSql(alias: string): string {
    return `(select min(case
            when wanted = any(array[name, short_name]) then 0
            when starts_with(short_name, wanted) or starts_with(name, wanted) then 1
            when position(' ' || wanted in name) > 0 then 2
            else 3
        end)
        from (select "searchText"(?) as wanted) as search,
            lateral (
                select "nameSearchText" as name from "TitleTranslation" where "title" = ${alias}."id"
                union all values (${alias}."originalNameSearchText"), (${alias}."detectedNameSearchText")
            ) as names,
            lateral (select regexp_replace(name, '^(${Object.values(articles).join("|")}) ', '') as short_name) as short_names
        where name is not null)`;
}

function getDirection(direction: SortDirection): "desc nulls last" | "asc nulls last" {
    return direction === SortDirection.DESC ? "desc nulls last" : "asc nulls last";
}

function getOrderBy(
    { field, direction }: TitleSort,
    { language, search = "", timeZone, mainRatingSource }: { language: Language; search?: string; timeZone: string; mainRatingSource: RatingSource },
): QueryOrderMap<Title> | QueryOrderMap<Title>[] {
    const nullsLast = getDirection(direction);
    if (field === TitleSortField.sortName) {
        return getNameOrder(language, direction);
    }
    if (field === TitleSortField.size) {
        return { [raw((alias) => `(select sum("size") from "MediaFile" where "title" = ${alias}."id")`)]: nullsLast };
    }
    if (field === TitleSortField.year) {
        return { year: nullsLast };
    }
    if (field === TitleSortField.rating) {
        return { [raw((alias) => getWeightedRatingSql(alias, mainRatingSource))]: nullsLast };
    }
    if (field === TitleSortField.random) {
        return { [raw("random()")]: nullsLast };
    }
    if (field === TitleSortField.randomOfDay) {
        return { [raw((alias) => `md5(${alias}."id"::text || (now() at time zone ?)::date)`, [timeZone])]: nullsLast };
    }
    if (field === TitleSortField.relevance) {
        return { [raw(getSearchRankSql, [search])]: nullsLast };
    }
    return gqlSortToMikroOrmOrderBy([{ field, direction }]) as QueryOrderMap<Title>[];
}
