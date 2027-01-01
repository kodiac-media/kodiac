import { AffectedEntity, RequiredPermission } from "@dextinity/cms-api";
import { EntityManager } from "@mikro-orm/postgresql";
import { Inject } from "@nestjs/common";
import { Args, ID, Int, Mutation, Parent, Query, ResolveField, Resolver } from "@nestjs/graphql";
import { Config } from "@src/config/config";
import { CONFIG } from "@src/config/config.module";

import { ImageUpdateInput } from "./dto/image.input";
import { TitleImage } from "./dto/title-image.object";
import { Episode } from "./entities/episode.entity";
import { Season } from "./entities/season.entity";
import { Title } from "./entities/title.entity";
import { getImageUrl } from "./get-image-url";
import { TitleMetadataService } from "./metadata/title-metadata.service";
import { isUploadedImage } from "./uploaded-image";

@Resolver(() => Season)
@RequiredPermission(["library"], { skipScopeCheck: true })
export class SeasonResolver {
    constructor(
        @Inject(CONFIG) private readonly config: Config,
        private readonly entityManager: EntityManager,
        private readonly titleMetadataService: TitleMetadataService,
    ) {}

    @Query(() => Season)
    @AffectedEntity(Season)
    async season(@Args("id", { type: () => ID }) id: string): Promise<Season> {
        return this.entityManager.findOneOrFail(Season, id);
    }

    @Mutation(() => Season, { description: "Scans keep a chosen poster" })
    @AffectedEntity(Season)
    async updateSeasonPoster(
        @Args("id", { type: () => ID }) id: string,
        @Args("input", { type: () => ImageUpdateInput }) { path }: ImageUpdateInput,
    ): Promise<Season> {
        const season = await this.entityManager.findOneOrFail(Season, id);
        if (path) {
            season.choosePoster(path);
        } else {
            await this.titleMetadataService.resetSeasonPoster(season);
        }
        await this.entityManager.flush();
        return season;
    }

    @ResolveField(() => String, { nullable: true, description: "Falls back to the poster of the series" })
    async posterUrl(@Parent() season: Season, @Args("width", { type: () => Int }) width: number): Promise<string | null> {
        return getImageUrl(this.config, `seasons/${season.id}/poster`, await season.loadPosterPath(), width);
    }

    @ResolveField(() => Boolean)
    hasUploadedPoster(@Parent() { posterPath }: Season): boolean {
        return isUploadedImage(posterPath);
    }

    @ResolveField(() => [TitleImage], {
        nullable: true,
        description: "Posters in the metadata source, the best rated ones first. `null` if the series has no entry there.",
    })
    async availablePosters(@Parent() season: Season): Promise<TitleImage[] | null> {
        const images = await this.titleMetadataService.getSeasonPosters(season);
        return images && images.map((image) => ({ ...image, type: "poster", isCurrent: image.path === season.posterPath }));
    }

    @ResolveField(() => Title)
    async title(@Parent() season: Season): Promise<Title> {
        return season.title.loadOrFail();
    }

    @ResolveField(() => [Episode])
    async episodes(@Parent() season: Season): Promise<Episode[]> {
        return season.episodes.loadItems();
    }
}
