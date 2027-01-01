import { AffectedEntity, RequiredPermission } from "@dextinity/cms-api";
import { EntityManager } from "@mikro-orm/postgresql";
import { Inject } from "@nestjs/common";
import { Args, ID, Int, Mutation, Parent, Query, ResolveField, Resolver } from "@nestjs/graphql";
import { Config } from "@src/config/config";
import { CONFIG } from "@src/config/config.module";

import { EpisodeUpdateInput } from "./dto/episode.input";
import { ImageUpdateInput } from "./dto/image.input";
import { TitleImage } from "./dto/title-image.object";
import { Episode } from "./entities/episode.entity";
import { EpisodeTranslation } from "./entities/episode-translation.entity";
import { Language, TranslatedField } from "./entities/library.enums";
import { MediaFile } from "./entities/media-file.entity";
import { Season } from "./entities/season.entity";
import { getEpisodesInFile } from "./episodes-in-file";
import { getEpisodeRuntime, getFileRuntime } from "./get-episode-runtime";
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

    @Mutation(() => Episode, { description: "Scans keep a chosen scene image" })
    @AffectedEntity(Episode)
    async updateEpisodeStill(
        @Args("id", { type: () => ID }) id: string,
        @Args("input", { type: () => ImageUpdateInput }) { path }: ImageUpdateInput,
    ): Promise<Episode> {
        const episode = await this.entityManager.findOneOrFail(Episode, id);
        if (path) {
            episode.chooseStill(path);
        } else {
            await this.titleMetadataService.resetEpisodeStill(episode);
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

    @ResolveField(() => Int, { nullable: true, description: "Length of the file. Falls back to the metadata source." })
    async runtimeMinutes(@Parent() episode: Episode): Promise<number | null> {
        return getEpisodeRuntime(await this.loadFiles(episode), episode.runtimeMinutes);
    }

    @ResolveField(() => String, { nullable: true, description: "Image of a scene" })
    stillUrl(@Parent() { id, stillPath }: Episode, @Args("width", { type: () => Int }) width: number): string | null {
        return getImageUrl(this.config, `episodes/${id}/still`, stillPath, width);
    }

    @ResolveField(() => Boolean)
    hasUploadedStill(@Parent() { stillPath }: Episode): boolean {
        return isUploadedImage(stillPath);
    }

    @ResolveField(() => [TitleImage], {
        nullable: true,
        description: "Scene images in the metadata source, the best rated ones first. `null` if the series has no entry there.",
    })
    async availableStills(@Parent() episode: Episode): Promise<TitleImage[] | null> {
        const images = await this.titleMetadataService.getEpisodeStills(episode);
        return images && images.map((image) => ({ ...image, type: "still", isCurrent: image.path === episode.stillPath }));
    }

    @ResolveField(() => [Episode], {
        description: "All episodes of the file that contains this one, also itself. Clients play them together.",
    })
    async episodesInFile(@Parent() episode: Episode): Promise<Episode[]> {
        return getEpisodesInFile(episode, await this.loadFiles(episode));
    }

    @ResolveField(() => Int, { nullable: true, description: "Length of all `episodesInFile` together" })
    async fileRuntimeMinutes(@Parent() episode: Episode): Promise<number | null> {
        const files = await this.loadFiles(episode);
        return getFileRuntime(files, getEpisodesInFile(episode, files));
    }

    @ResolveField(() => Season)
    async season(@Parent() episode: Episode): Promise<Season> {
        return episode.season.loadOrFail();
    }

    @ResolveField(() => [MediaFile])
    async files(@Parent() episode: Episode): Promise<MediaFile[]> {
        return episode.files.loadItems();
    }

    private async loadFiles(episode: Episode): Promise<MediaFile[]> {
        const files = await episode.files.loadItems();
        await this.entityManager.populate(files, ["episodes"]);
        return files;
    }

    private async getText(episode: Episode, field: TranslatedField, language: Language): Promise<string | null> {
        const translations = await episode.translations.loadItems();
        const getTranslated = (wanted: Language) => translations.find((translation) => translation.language === wanted)?.[field];
        return getTranslated(language) || getTranslated(Language.en) || null;
    }
}
