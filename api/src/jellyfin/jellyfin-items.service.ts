import { SortDirection } from "@dextinity/cms-api";
import { EntityManager, type FilterQuery, raw } from "@mikro-orm/postgresql";
import { Injectable } from "@nestjs/common";
import { TitleSortField } from "@src/library/dto/title.sort";
import { Episode } from "@src/library/entities/episode.entity";
import { Library } from "@src/library/entities/library.entity";
import { type Genre, type Language, TitleType } from "@src/library/entities/library.enums";
import { MediaFile } from "@src/library/entities/media-file.entity";
import { Season } from "@src/library/entities/season.entity";
import { Title } from "@src/library/entities/title.entity";
import { TitleListService } from "@src/library/title-list.service";

import type { ItemKind, ItemsQuery } from "./items-query";
import { type JellyfinItem, JellyfinItemMapper } from "./jellyfin-item.mapper";
import { JellyfinUserDataService } from "./jellyfin-user-data.service";
import { isStarted, isTitleWatched, isWatched, playableEpisode } from "./watch-conditions";

export interface ItemsPage {
    Items: JellyfinItem[];
    TotalRecordCount: number;
    StartIndex: number;
}

type Parent = { library: Library } | { title: Title } | { season: Season };
interface Page {
    offset: number;
    limit: number;
}
type FindPage = (page: Page) => Promise<[JellyfinItem[], number]>;

const episodeRelations = ["season.title.translations", "season.title.ratings", "translations", "files.episodes"] as const;
const titleRelations = ["translations", "ratings"] as const;

@Injectable()
export class JellyfinItemsService {
    constructor(
        private readonly entityManager: EntityManager,
        private readonly mapper: JellyfinItemMapper,
        private readonly titleListService: TitleListService,
        private readonly userDataService: JellyfinUserDataService,
    ) {}

    async findLibraries(): Promise<ItemsPage> {
        const libraries = await this.entityManager.find(Library, {}, { orderBy: { name: "asc", id: "asc" } });
        const items = await Promise.all(libraries.map((library) => this.mapLibrary(library)));
        return { Items: items, TotalRecordCount: items.length, StartIndex: 0 };
    }

    async findItem(id: string, language: Language): Promise<JellyfinItem | null> {
        const library = await this.entityManager.findOne(Library, id);
        if (library) {
            return this.mapLibrary(library);
        }
        const [item] = await this.findByIds([id], language);
        return item ?? null;
    }

    async findByIds(ids: string[], language: Language): Promise<JellyfinItem[]> {
        const items = await Promise.all([
            this.entityManager.find(Title, { id: { $in: ids } }, { populate: titleRelations }).then((titles) => this.mapTitles(titles, language)),
            this.entityManager
                .find(Season, { id: { $in: ids } }, { populate: ["title.translations"] })
                .then((seasons) => seasons.map((season) => this.mapper.mapSeason(season, season.title.getEntity(), language))),
            this.entityManager
                .find(Episode, { id: { $in: ids } }, { populate: episodeRelations })
                .then((episodes) => episodes.map((episode) => this.mapper.mapEpisode(episode, language))),
        ]);
        const order = new Map(ids.map((id, index) => [id.replaceAll("-", ""), index]));
        return this.userDataService.addTo(items.flat().sort((a, b) => (order.get(a.Id) ?? 0) - (order.get(b.Id) ?? 0)));
    }

    async find(query: ItemsQuery, language: Language): Promise<ItemsPage> {
        const { offset, limit, parentId } = query;
        const empty = { Items: [], TotalRecordCount: 0, StartIndex: offset };
        // Kodiac has no favorites yet
        if (query.isFavorite || parentId === null) {
            return empty;
        }
        if (query.ids) {
            const items = (await this.findByIds(query.ids, language)).filter(({ Type }) => !query.kinds || query.kinds.includes(Type as ItemKind));
            return { Items: items.slice(offset, offset + limit), TotalRecordCount: items.length, StartIndex: offset };
        }

        const parent = parentId ? await this.findParent(parentId) : undefined;
        if (parent === null) {
            return empty;
        }
        if (!parent && !query.kinds && !query.isRecursive && !query.search) {
            return this.findLibraries();
        }

        const kinds = (query.kinds ?? getDefaultKinds(parent, query.isRecursive)).filter((kind) => !query.excludedKinds.includes(kind));
        const sources: FindPage[] = [];
        const titleTypes = [...(kinds.includes("Movie") ? [TitleType.movie] : []), ...(kinds.includes("Series") ? [TitleType.series] : [])];
        if (titleTypes.length > 0 && (!parent || "library" in parent)) {
            sources.push((page) => this.findTitles({ ...query, ...page }, { types: titleTypes, library: parent?.library, language }));
        }
        if (kinds.includes("Season") && parent && "title" in parent) {
            sources.push((page) => this.findSeasons(parent.title, page, language));
        }
        if (kinds.includes("Episode")) {
            sources.push((page) => this.findEpisodes({ ...query, ...page }, parent, language));
        }
        const [Items, TotalRecordCount] = await joinPages(sources, { offset, limit });
        return { Items: await this.userDataService.addTo(Items), TotalRecordCount, StartIndex: offset };
    }

    async findSeasonsOfSeries(titleId: string, language: Language): Promise<ItemsPage | null> {
        const title = await this.entityManager.findOne(Title, { id: titleId, type: TitleType.series });
        if (!title) {
            return null;
        }
        const [Items, TotalRecordCount] = await this.findSeasons(title, { offset: 0, limit: Number.MAX_SAFE_INTEGER }, language);
        return { Items: await this.userDataService.addTo(Items), TotalRecordCount, StartIndex: 0 };
    }

    /** The newest titles first, each series once. */
    async findLatest(query: ItemsQuery, language: Language): Promise<JellyfinItem[]> {
        const sort = [{ field: TitleSortField.createdAt, direction: SortDirection.DESC }];
        const kinds: ItemKind[] = query.kinds?.filter((kind) => kind === "Movie" || kind === "Series") ?? [];
        const { Items } = await this.find({ ...query, kinds: kinds.length > 0 ? kinds : ["Movie", "Series"], isRecursive: true, sort }, language);
        return Items;
    }

    async findGenres(parentId: string | null | undefined): Promise<Genre[]> {
        const rows = await this.entityManager.execute<{ genre: Genre }[]>(
            `select distinct unnest("genres") as "genre" from "Title" ${parentId ? `where "library" = ?` : ""} order by 1`,
            parentId ? [parentId] : [],
        );
        return rows.map(({ genre }) => genre);
    }

    /** The chosen title, otherwise the last added one. */
    async findBanner(library: Library): Promise<Title | null> {
        return (
            (await library.bannerTitle?.load()) ??
            this.entityManager.findOne(Title, { library, backdropPath: { $ne: null } }, { orderBy: { createdAt: "desc", id: "asc" } })
        );
    }

    private async mapLibrary(library: Library): Promise<JellyfinItem> {
        return this.mapper.mapLibrary(library, await this.findBanner(library));
    }

    private async findParent(id: string): Promise<Parent | null> {
        const library = await this.entityManager.findOne(Library, id);
        if (library) {
            return { library };
        }
        const title = await this.entityManager.findOne(Title, { id, type: TitleType.series });
        if (title) {
            return { title };
        }
        const season = await this.entityManager.findOne(Season, id);
        return season && { season };
    }

    private async findTitles(
        { search, genres, years, nameStart, isWatched: watched, isStarted: started, sort, offset, limit }: ItemsQuery,
        { types, library, language }: { types: TitleType[]; library?: Library; language: Language },
    ): Promise<[JellyfinItem[], number]> {
        const condition: FilterQuery<Title> = {
            type: { $in: types },
            ...(library ? { library } : {}),
            ...(years ? { year: { $in: years } } : {}),
            ...(nameStart ? { $or: [{ translations: { $some: startsWith("name", nameStart) } }, startsWith("detectedName", nameStart)] } : {}),
            ...(watched === undefined ? {} : { [isTitleWatched()]: watched }),
            ...(started ? { [isStarted("title")]: true } : {}),
        };
        const [titles, count] = await this.titleListService.findAndCount({
            condition,
            search,
            genres,
            isPlayable: true,
            withoutDuplicates: !library,
            language,
            sort,
            offset,
            limit,
        });
        await this.entityManager.populate(titles, titleRelations);
        return [await this.mapTitles(titles, language), count];
    }

    private async mapTitles(titles: Title[], language: Language): Promise<JellyfinItem[]> {
        const movieIds = titles.filter(({ type }) => type === TitleType.movie).map(({ id }) => id);
        const files = await this.entityManager.find(MediaFile, { title: { $in: movieIds }, problem: null }, { orderBy: { path: "asc" } });
        return titles.map((title) =>
            this.mapper.mapTitle(
                title,
                language,
                files.find((file) => file.title?.id === title.id),
            ),
        );
    }

    private async findSeasons(title: Title, { offset, limit }: Page, language: Language): Promise<[JellyfinItem[], number]> {
        await this.entityManager.populate(title, titleRelations);
        const [seasons, count] = await this.entityManager.findAndCount(
            Season,
            { title, episodes: { $some: { [playableEpisode()]: true } } },
            { orderBy: { number: "asc" }, offset, limit: Math.min(limit, 1000) },
        );
        return [seasons.map((season) => this.mapper.mapSeason(season, title, language)), count];
    }

    private async findEpisodes(
        { search, genres, years, isWatched: watched, isStarted: started, sort, offset, limit }: ItemsQuery,
        parent: Parent | undefined,
        language: Language,
    ): Promise<[JellyfinItem[], number]> {
        const where: FilterQuery<Episode> = {
            [playableEpisode()]: true,
            ...(watched === undefined ? {} : { [isWatched("episode")]: watched }),
            ...(started ? { [isStarted("episode")]: true } : {}),
            season: {
                ...(parent && "season" in parent ? { id: parent.season.id } : {}),
                title: {
                    ...(parent && "title" in parent ? { id: parent.title.id } : {}),
                    ...(parent && "library" in parent ? { library: parent.library } : {}),
                    ...(genres ? { genres: { $overlap: genres } } : {}),
                    ...(years ? { year: { $in: years } } : {}),
                },
            },
            ...(search ? { $and: search.split(/\s+/).map((word) => ({ translations: { $some: contains("name", word) } })) } : {}),
        };
        const [{ field, direction }] = sort;
        const inOrder = [{ season: { title: { detectedKey: "asc", id: "asc" }, number: "asc" } }, { number: "asc" }] as const;
        const byDate = { airDate: direction === SortDirection.DESC ? "desc nulls last" : "asc nulls last" } as const;
        const isByDate = field === TitleSortField.createdAt || field === TitleSortField.year;
        const [episodes, count] = await this.entityManager.findAndCount(Episode, where, {
            populate: episodeRelations,
            // The series of the episodes decides about everything else
            orderBy: [...(isByDate && !(parent && "season" in parent) ? [byDate] : []), ...inOrder],
            offset,
            limit,
        });
        return [episodes.map((episode) => this.mapper.mapEpisode(episode, language)), count];
    }
}

function getDefaultKinds(parent: Parent | undefined, isRecursive: boolean): ItemKind[] {
    if (!parent || "library" in parent) {
        return ["Movie", "Series"];
    }
    if ("title" in parent) {
        return isRecursive ? ["Season", "Episode"] : ["Season"];
    }
    return ["Episode"];
}

function startsWith(column: string, text: string) {
    return { [raw((alias) => `starts_with("searchKey"(${alias}."${column}"), "searchKey"(?))`, [text])]: true };
}

function contains(column: string, text: string) {
    return { [raw((alias) => `"searchKey"(${alias}."${column}") like '%' || "searchKey"(?) || '%'`, [text])]: [] };
}

/** Shows the results of several searches as one list. */
async function joinPages(sources: FindPage[], { offset, limit }: Page): Promise<[JellyfinItem[], number]> {
    const items: JellyfinItem[] = [];
    let total = 0;
    for (const find of sources) {
        const [page, count] = await find({ offset: Math.max(offset - total, 0), limit: limit - items.length });
        // Also counts the results if the page is already full
        items.push(...page);
        total += count;
    }
    return [items, total];
}
