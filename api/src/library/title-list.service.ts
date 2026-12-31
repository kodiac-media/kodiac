import { gqlArgsToMikroOrmQuery, gqlSortToMikroOrmOrderBy, SortDirection } from "@dextinity/cms-api";
import { EntityManager, type FilterQuery, type QueryOrderMap, raw } from "@mikro-orm/postgresql";
import { Injectable } from "@nestjs/common";
import DataLoader from "dataloader";

import { type TitleSort, TitleSortField } from "./dto/title.sort";
import { type TitleFileSummary, VideoQuality } from "./dto/title-file-summary.object";
import type { TitlesArgs } from "./dto/titles.args";
import type { Language } from "./entities/library.enums";
import { DynamicRange } from "./entities/media-streams.object";
import { Title } from "./entities/title.entity";
import { TitleService } from "./title.service";

const qualities = Object.values(VideoQuality);

// Movies are often cropped to a wider format, so either the width or the height has to fit
const qualityRank = `case
    when "videoStreams"->0 is null then null
    when ("videoStreams"->0->>'width')::int >= 3200 or ("videoStreams"->0->>'height')::int >= 1800 then ${qualities.indexOf(VideoQuality.uhd)}
    when ("videoStreams"->0->>'width')::int >= 1800 or ("videoStreams"->0->>'height')::int >= 1000 then ${qualities.indexOf(VideoQuality.fullHd)}
    when ("videoStreams"->0->>'width')::int >= 1200 or ("videoStreams"->0->>'height')::int >= 700 then ${qualities.indexOf(VideoQuality.hd)}
    else ${qualities.indexOf(VideoQuality.sd)}
end`;

const dynamicRange = `"videoStreams"->0->>'dynamicRange'`;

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
    private readonly episodeCountLoader = new DataLoader((titleIds: readonly string[]) => this.loadEpisodeCounts([...titleIds]), { cache: false });

    constructor(
        private readonly entityManager: EntityManager,
        private readonly titleService: TitleService,
    ) {}

    async findAndCount({
        search,
        filter,
        qualities: wantedQualities,
        genres,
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
            const bestQuality = raw((alias) => `(select max(${qualityRank}) from "MediaFile" where "title" = ${alias}."id")`);
            conditions.push({ [bestQuality]: { $in: wantedQualities.map((quality) => qualities.indexOf(quality)) } });
        }
        if (genres) {
            conditions.push({ translations: { $some: { genres: { $overlap: genres } } } });
        }
        // Titles of the same scan can have the same values, and pages need a fixed order
        const orderBy = [...sort.flatMap((item) => getOrderBy(item, language)), { id: "asc" as const }];
        return this.entityManager.findAndCount(Title, { $and: conditions }, { offset, limit, orderBy });
    }

    async getGenres(libraryId: string, language: Language): Promise<string[]> {
        const rows = await this.entityManager.execute<{ genre: string }[]>(
            `select "genre" from (
                select distinct unnest("genres") as "genre" from "TitleTranslation"
                join "Title" on "Title"."id" = "TitleTranslation"."title"
                where "Title"."library" = ? and "TitleTranslation"."language" = ?
            ) as "genres" order by "genre" collate "und-x-icu"`,
            [libraryId, language],
        );
        return rows.map(({ genre }) => genre);
    }

    async getFileSummary(title: Title): Promise<TitleFileSummary> {
        return this.fileSummaryLoader.load(title.id);
    }

    async getEpisodeCount(title: Title): Promise<number> {
        return this.episodeCountLoader.load(title.id);
    }

    private async loadFileSummaries(titleIds: string[]): Promise<TitleFileSummary[]> {
        const em = this.entityManager.fork();
        const summaries = await em.execute<FileSummaryRow[]>(
            `select "title", count(*)::int as "count", sum("size") as "size", max(${qualityRank}) as "qualityRank",
                (array_agg(${dynamicRange} order by ${qualityRank} desc nulls last, ${dynamicRange} = 'sdr'))[1] as "dynamicRange"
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
                quality: typeof summary?.qualityRank === "number" ? qualities[summary.qualityRank] : null,
                dynamicRange: summary?.dynamicRange ?? null,
                audioLanguages: languages.filter(({ title }) => title === id).map(({ language }) => language),
            };
        });
    }

    private async loadEpisodeCounts(titleIds: string[]): Promise<number[]> {
        const rows = await this.entityManager.fork().execute<{ title: string; count: number }[]>(
            `select "Season"."title", count(*)::int as "count" from "Episode"
            join "Season" on "Season"."id" = "Episode"."season" where "Season"."title" in (?) group by "Season"."title"`,
            [titleIds],
        );
        return titleIds.map((id) => rows.find(({ title }) => title === id)?.count ?? 0);
    }
}

function getOrderBy({ field, direction }: TitleSort, language: Language): QueryOrderMap<Title> | QueryOrderMap<Title>[] {
    const nullsLast = direction === SortDirection.DESC ? "desc nulls last" : "asc nulls last";
    if (field === TitleSortField.sortName) {
        const getName = (alias: string) => `(select nullif("name", '') from "TitleTranslation" where "title" = ${alias}."id" and "language" = ?)`;
        // The same order of languages as in the field `name`
        const name = raw((alias) => `coalesce(${getName(alias)}, ${getName(alias)}, ${alias}."sortName") collate "und-x-icu"`, [language, "en"]);
        return { [name]: nullsLast };
    }
    if (field === TitleSortField.size) {
        return { [raw((alias) => `(select sum("size") from "MediaFile" where "title" = ${alias}."id")`)]: nullsLast };
    }
    if (field === TitleSortField.year) {
        return { year: nullsLast };
    }
    return gqlSortToMikroOrmOrderBy([{ field, direction }]) as QueryOrderMap<Title>[];
}
