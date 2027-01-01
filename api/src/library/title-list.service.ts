import { gqlArgsToMikroOrmQuery, gqlSortToMikroOrmOrderBy, SortDirection } from "@dextinity/cms-api";
import { EntityManager, type FilterQuery, type QueryOrderMap, raw } from "@mikro-orm/postgresql";
import { Injectable } from "@nestjs/common";
import DataLoader from "dataloader";

import { type TitleSort, TitleSortField } from "./dto/title.sort";
import type { TitleFileSummary } from "./dto/title-file-summary.object";
import type { TitlesArgs } from "./dto/titles.args";
import type { Library } from "./entities/library.entity";
import { type Genre, Language, RatingSource } from "./entities/library.enums";
import { DynamicRange } from "./entities/media-streams.object";
import { Title } from "./entities/title.entity";
import { countedMissingEpisodeSql } from "./missing-episodes";
import { TitleService } from "./title.service";
import { videoQualities, videoQualityRankSql } from "./video-quality";

const hasFileSql = `exists (select 1 from "MediaFile_episodes" as me where me."episode" = e."id")`;
const dynamicRange = `"videoStreams"->0->>'dynamicRange'`;

// Titles are sorted without them
const articles: Record<Language, string> = { de: "der|die|das|ein|eine", en: "the|a|an" };

// Added to the votes of every title, so that a single vote with 10 points is not enough for the top
const AVERAGE_RATING = 6.5;
const ASSUMED_VOTE_COUNT = 50;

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

    constructor(
        private readonly entityManager: EntityManager,
        private readonly titleService: TitleService,
    ) {}

    async findAndCount({
        search,
        filter,
        qualities: wantedQualities,
        genres,
        hasMissingEpisodes,
        isPlayable,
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
        if (isPlayable !== undefined) {
            conditions.push({ [raw((alias) => getPlayableSql(alias))]: isPlayable });
        }
        // Titles of the same scan can have the same values, and pages need a fixed order
        const orderBy = [...sort.flatMap((item) => getOrderBy(item, language)), { id: "asc" as const }];
        return this.entityManager.findAndCount(Title, { $and: conditions }, { offset, limit, orderBy });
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

function getPlayableSql(alias: string): string {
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

function getDirection(direction: SortDirection): "desc nulls last" | "asc nulls last" {
    return direction === SortDirection.DESC ? "desc nulls last" : "asc nulls last";
}

function getOrderBy({ field, direction }: TitleSort, language: Language): QueryOrderMap<Title> | QueryOrderMap<Title>[] {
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
        return {
            [raw(
                (alias) =>
                    `(select ("value" * "voteCount" + ${AVERAGE_RATING} * ${ASSUMED_VOTE_COUNT}) / ("voteCount" + ${ASSUMED_VOTE_COUNT})
                    from "TitleRating" where "title" = ${alias}."id" and "source" = '${RatingSource.tmdb}')`,
            )]: nullsLast,
        };
    }
    if (field === TitleSortField.random) {
        return { [raw("random()")]: nullsLast };
    }
    return gqlSortToMikroOrmOrderBy([{ field, direction }]) as QueryOrderMap<Title>[];
}
