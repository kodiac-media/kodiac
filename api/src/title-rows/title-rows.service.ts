import { SortDirection } from "@dextinity/cms-api";
import { EntityManager } from "@mikro-orm/postgresql";
import { Injectable } from "@nestjs/common";
import { TitleSortField } from "@src/library/dto/title.sort";
import { Episode } from "@src/library/entities/episode.entity";
import { Language } from "@src/library/entities/library.enums";
import { Title } from "@src/library/entities/title.entity";
import { TitleListService } from "@src/library/title-list.service";
import { SettingsService } from "@src/settings/settings.service";

import type { Recommendation } from "./dto/recommendation.object";
import type { UpcomingEpisode } from "./dto/upcoming-episode.object";
import { sortBySimilarity } from "./sort-by-similarity";

/** The most similar titles are chosen from the best rated ones. */
const MAX_CANDIDATES = 200;
/** Long-running series know many episodes in advance, of which only the next one counts. */
const MAX_EPISODES = 1000;

@Injectable()
export class TitleRowsService {
    constructor(
        private readonly entityManager: EntityManager,
        private readonly settingsService: SettingsService,
        private readonly titleListService: TitleListService,
    ) {}

    /** Returns `null` if the viewer has not finished anything whose genres are known. */
    async findRecommendation(viewerId: string, limit: number): Promise<Recommendation | null> {
        const started = await this.entityManager.execute<{ id: string; lastFinishedAt: string | null }[]>(
            `select t."id", max(ps."lastWatchedAt") filter (where ps."isWatched" and cardinality(t."genres") > 0) as "lastFinishedAt"
            from "PlaybackState" as ps
            left join "Episode" as e on e."id" = ps."episode"
            left join "Season" as s on s."id" = e."season"
            join "Title" as t on t."id" = coalesce(ps."title", s."title")
            where ps."viewerId" = ? group by t."id" order by "lastFinishedAt" desc nulls last, t."id"`,
            [viewerId],
        );
        const last = started.at(0);
        if (!last?.lastFinishedAt) {
            return null;
        }
        const basedOn = await this.entityManager.findOneOrFail(Title, last.id);
        const [candidates] = await this.titleListService.findAndCount({
            genres: basedOn.genres,
            isPlayable: true,
            withoutDuplicates: true,
            excludedIds: started.map(({ id }) => id),
            language: Language.en,
            sort: [{ field: TitleSortField.rating, direction: SortDirection.DESC }],
            offset: 0,
            limit: MAX_CANDIDATES,
        });
        return { basedOn, titles: sortBySimilarity(candidates, basedOn).slice(0, limit) };
    }

    /** The next episode of each series that has not aired yet, the earliest one first. */
    async findUpcomingEpisodes(limit: number): Promise<UpcomingEpisode[]> {
        const { timeZone } = await this.settingsService.get();
        // This locale writes dates like the database
        const today = new Intl.DateTimeFormat("sv-SE", { timeZone }).format(new Date());
        const episodes = await this.entityManager.find(
            Episode,
            // An episode of today can already have a file
            { airDate: { $gte: today }, files: { $none: {} }, season: { number: { $gt: 0 } } },
            { orderBy: [{ airDate: "asc" }, { season: { number: "asc" } }, { number: "asc" }], populate: ["season.title"], limit: MAX_EPISODES },
        );
        const nextBySeries = new Map<string, UpcomingEpisode>();
        for (const episode of episodes) {
            const title = episode.season.getEntity().title.getEntity();
            // The same series can be in several libraries, also without metadata
            const key = title.metadataId ?? title.detectedKey;
            if (!nextBySeries.has(key)) {
                nextBySeries.set(key, { title, episode });
            }
        }
        return [...nextBySeries.values()].slice(0, limit);
    }
}
