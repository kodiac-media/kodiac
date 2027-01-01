import { AffectedEntity, RequiredPermission } from "@dextinity/cms-api";
import { EntityManager } from "@mikro-orm/postgresql";
import { Inject } from "@nestjs/common";
import { Args, ID, Int, Mutation, Parent, Query, ResolveField, Resolver } from "@nestjs/graphql";
import { Config } from "@src/config/config";
import { CONFIG } from "@src/config/config.module";

import { EpisodeUpdateInput } from "./dto/episode.input";
import { EpisodeImageUpdateInput } from "./dto/episode-image.input";
import { TitleImage } from "./dto/title-image.object";
import { Episode } from "./entities/episode.entity";
import { EpisodeTranslation } from "./entities/episode-translation.entity";
import { EpisodeImageType, Language, TranslatedField } from "./entities/library.enums";
import { MediaFile } from "./entities/media-file.entity";
import { Season } from "./entities/season.entity";
import { getImageUrl } from "./get-image-url";
import { getOrCreateEpisodeTranslation, TitleMetadataService } from "./metadata/title-metadata.service";
import { updateTranslations } from "./update-translations";
import { isUploadedImage } from "./uploaded-image";

@Resolver(() => Episode)
@RequiredPermission(["library"], { skipScopeCheck: true })
export class EpisodeResolver {
    constructor(
        @Inject(CONFIG) private readonly config: Config,
        private readonly entityManager: EntityManager,
        private readonly titleMetadataService: TitleMetadataService,
    ) {}

    @Query(() => Episode)
    @AffectedEntity(Episode)
    async episode(@Args("id", { type: () => ID }) id: string): Promise<Episode> {
        return this.entityManager.findOneOrFail(Episode, id);
    }

    @Mutation(() => Episode)
    @AffectedEntity(Episode)
    async updateEpisode(
        @Args("id", { type: () => ID }) id: string,
        @Args("input", { type: () => EpisodeUpdateInput }) { translations }: EpisodeUpdateInput,
    ): Promise<Episode> {
        const episode = await this.entityManager.findOneOrFail(Episode, id, { populate: ["translations", "season"] });
        const hasUnlockedFields = updateTranslations(
            (language) => getOrCreateEpisodeTranslation(this.entityManager, episode, language),
            translations,
        );
        // Changed translations alone would not update it
        episode.updatedAt = new Date();
        await this.entityManager.flush();
        if (!hasUnlockedFields) {
            return episode;
        }
        await this.titleMetadataService.refresh(episode.season.$.title.id, { loadMetadata: true });
        // The metadata service changes the episode with its own entity manager
        this.entityManager.clear();
        return this.entityManager.findOneOrFail(Episode, id);
    }

    @Mutation(() => Episode, { description: "Scans keep a chosen image" })
    @AffectedEntity(Episode)
    async updateEpisodeImage(
        @Args("id", { type: () => ID }) id: string,
        @Args("input", { type: () => EpisodeImageUpdateInput }) { type, path }: EpisodeImageUpdateInput,
    ): Promise<Episode> {
        const episode = await this.entityManager.findOneOrFail(Episode, id);
        if (path) {
            episode.chooseImage(type, path);
        } else {
            await this.titleMetadataService.resetEpisodeImage(episode, type);
        }
        await this.entityManager.flush();
        return episode;
    }

    @ResolveField(() => String, { nullable: true, description: "Falls back to English" })
    async name(
        @Parent() episode: Episode,
        @Args("language", { type: () => Language, defaultValue: Language.en }) language: Language,
    ): Promise<string | null> {
        return this.getText(episode, TranslatedField.name, language);
    }

    @ResolveField(() => String, { nullable: true, description: "Falls back to English" })
    async overview(
        @Parent() episode: Episode,
        @Args("language", { type: () => Language, defaultValue: Language.en }) language: Language,
    ): Promise<string | null> {
        return this.getText(episode, TranslatedField.overview, language);
    }

    @ResolveField(() => [EpisodeTranslation])
    async translations(@Parent() episode: Episode): Promise<EpisodeTranslation[]> {
        return episode.translations.loadItems();
    }

    @ResolveField(() => String, { nullable: true, description: "Image of a scene" })
    stillUrl(@Parent() { id, stillPath }: Episode, @Args("width", { type: () => Int }) width: number): string | null {
        return getImageUrl(this.config, `episodes/${id}/still`, stillPath, width);
    }

    @ResolveField(() => String, { nullable: true, description: "Falls back to the poster of the season and the series" })
    async posterUrl(@Parent() episode: Episode, @Args("width", { type: () => Int }) width: number): Promise<string | null> {
        return getImageUrl(this.config, `episodes/${episode.id}/poster`, await episode.loadImagePath(EpisodeImageType.poster), width);
    }

    @ResolveField(() => [EpisodeImageType], { description: "Chosen manually, therefore not overwritten by the metadata source" })
    lockedImages(@Parent() episode: Episode): EpisodeImageType[] {
        return episode.getLockedImages();
    }

    @ResolveField(() => [EpisodeImageType], { description: "Images that were uploaded instead of coming from the metadata source" })
    uploadedImages(@Parent() { posterPath, stillPath }: Episode): EpisodeImageType[] {
        const paths = { poster: posterPath, still: stillPath };
        return Object.values(EpisodeImageType).filter((type) => isUploadedImage(paths[type]));
    }

    @ResolveField(() => [TitleImage], {
        nullable: true,
        description:
            "Images in the metadata source, the best rated ones first. Posters are those of the season. `null` if the series has no entry there.",
    })
    async availableImages(
        @Parent() episode: Episode,
        @Args("type", { type: () => EpisodeImageType }) type: EpisodeImageType,
    ): Promise<TitleImage[] | null> {
        const images = await this.titleMetadataService.getEpisodeImages(episode, type);
        const currentPath = await episode.loadImagePath(type);
        return images && images.map((image) => ({ ...image, type, isCurrent: image.path === currentPath }));
    }

    @ResolveField(() => Season)
    async season(@Parent() episode: Episode): Promise<Season> {
        return episode.season.loadOrFail();
    }

    @ResolveField(() => [MediaFile])
    async files(@Parent() episode: Episode): Promise<MediaFile[]> {
        return episode.files.loadItems();
    }

    private async getText(episode: Episode, field: TranslatedField, language: Language): Promise<string | null> {
        const translations = await episode.translations.loadItems();
        const getTranslated = (wanted: Language) => translations.find((translation) => translation.language === wanted)?.[field];
        return getTranslated(language) || getTranslated(Language.en) || null;
    }
}
