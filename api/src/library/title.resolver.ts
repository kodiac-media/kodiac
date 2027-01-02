import { AffectedEntity, RequiredPermission } from "@dextinity/cms-api";
import { EntityManager } from "@mikro-orm/postgresql";
import { Inject } from "@nestjs/common";
import { Args, ID, Int, Mutation, Parent, Query, ResolveField, Resolver } from "@nestjs/graphql";
import { Config } from "@src/config/config";
import { CONFIG } from "@src/config/config.module";

import { EntryAssignmentInput } from "./dto/entry-assignment.input";
import { EntryEpisodes } from "./dto/entry-episodes.object";
import { FileProblem } from "./dto/file-problem.object";
import { MetadataCandidate } from "./dto/metadata-candidate.object";
import { PaginatedTitles } from "./dto/paginated-titles";
import { RatingsProviderInfo } from "./dto/ratings-provider-info.object";
import { TitleUpdateInput } from "./dto/title.input";
import { TitleEdition } from "./dto/title-edition.object";
import { TitleFileSummary } from "./dto/title-file-summary.object";
import { TitleImageUpdateInput } from "./dto/title-image.input";
import { TitleImage } from "./dto/title-image.object";
import { TitleLogoUpdateInput } from "./dto/title-logo.input";
import { TitleLogo } from "./dto/title-logo.object";
import { TitleThumbnailUpdateInput } from "./dto/title-thumbnail.input";
import { TitleThumbnail } from "./dto/title-thumbnail.object";
import { TitlesArgs } from "./dto/titles.args";
import { groupByEdition } from "./editions";
import { Episode } from "./entities/episode.entity";
import { Library } from "./entities/library.entity";
import { Genre, Language, TitleBadge, TitleImageType, TitleType } from "./entities/library.enums";
import { MediaFile } from "./entities/media-file.entity";
import { Season } from "./entities/season.entity";
import { Title } from "./entities/title.entity";
import { TitleRating } from "./entities/title-rating.entity";
import { TitleTranslation } from "./entities/title-translation.entity";
import { getImageUrl } from "./get-image-url";
import { getTitleLogo } from "./get-title-logo";
import { getTitleThumbnail } from "./get-title-thumbnail";
import { MetadataProvider } from "./metadata/metadata-provider";
import { TitleCandidatesService } from "./metadata/title-candidates.service";
import { getOrCreateTranslation, TitleMetadataService } from "./metadata/title-metadata.service";
import { isMissing } from "./missing-episodes";
import { RatingsService } from "./ratings/ratings.service";
import { TitleService } from "./title.service";
import { TitleAssignmentService } from "./title-assignment.service";
import { TitleListService } from "./title-list.service";
import { isUploadedImage } from "./uploaded-image";
import { getVideoQuality } from "./video-quality";

@Resolver(() => Title)
@RequiredPermission(["library"], { skipScopeCheck: true })
export class TitleResolver {
    constructor(
        @Inject(CONFIG) private readonly config: Config,
        private readonly entityManager: EntityManager,
        private readonly metadataProvider: MetadataProvider,
        private readonly ratingsService: RatingsService,
        private readonly titleAssignmentService: TitleAssignmentService,
        private readonly titleCandidatesService: TitleCandidatesService,
        private readonly titleListService: TitleListService,
        private readonly titleMetadataService: TitleMetadataService,
        private readonly titleService: TitleService,
    ) {}

    @Query(() => Title)
    @AffectedEntity(Title)
    async title(@Args("id", { type: () => ID }) id: string): Promise<Title> {
        return this.entityManager.findOneOrFail(Title, id);
    }

    @Query(() => PaginatedTitles)
    async titles(@Args() args: TitlesArgs): Promise<PaginatedTitles> {
        const [titles, totalCount] = await this.titleListService.findAndCount(args);
        return new PaginatedTitles(titles, totalCount);
    }

    @Query(() => [Genre], { description: "Genres of all titles in the library" })
    @AffectedEntity(Library, { idArg: "libraryId" })
    async titleGenres(@Args("libraryId", { type: () => ID }) libraryId: string): Promise<Genre[]> {
        return this.titleListService.getGenres(libraryId);
    }

    @Query(() => Boolean, { description: "Whether titles, descriptions and images can be loaded" })
    async isMetadataSourceConfigured(): Promise<boolean> {
        return this.metadataProvider.isConfigured();
    }

    @Query(() => [MetadataCandidate], { description: "Searches the metadata source for entries that fit the title" })
    @AffectedEntity(Title, { idArg: "titleId" })
    async metadataCandidates(
        @Args("titleId", { type: () => ID }) titleId: string,
        @Args("search", { description: "Name, ID in TMDB or link to TMDB" }) search: string,
        @Args("language", { type: () => Language }) language: Language,
        @Args("type", { type: () => TitleType, nullable: true, description: "Default: type of the title" }) type?: TitleType,
    ): Promise<MetadataCandidate[]> {
        const title = await this.entityManager.findOneOrFail(Title, titleId);
        return this.titleCandidatesService.find(title, { search, type: type ?? title.type, language });
    }

    @Query(() => EntryEpisodes, { description: "Episodes of a series in the metadata source that the file of the title can be" })
    @AffectedEntity(Title, { idArg: "titleId" })
    async entryEpisodes(
        @Args("titleId", { type: () => ID }) titleId: string,
        @Args("metadataId", { type: () => ID }) metadataId: string,
        @Args("language", { type: () => Language }) language: Language,
    ): Promise<EntryEpisodes> {
        return this.titleAssignmentService.getEntryEpisodes(await this.entityManager.findOneOrFail(Title, titleId), metadataId, language);
    }

    @Mutation(() => Title)
    @AffectedEntity(Title)
    async updateTitle(
        @Args("id", { type: () => ID }) id: string,
        @Args("input", { type: () => TitleUpdateInput }) input: TitleUpdateInput,
    ): Promise<Title> {
        const title = await this.entityManager.findOneOrFail(Title, id, { populate: ["translations"] });
        const hasUnlockedFields = this.titleService.update(title, input);
        await this.entityManager.flush();
        return hasUnlockedFields ? this.refresh(title) : title;
    }

    @Mutation(() => Title, { description: "Scans keep a chosen image" })
    @AffectedEntity(Title)
    async updateTitleImage(
        @Args("id", { type: () => ID }) id: string,
        @Args("input", { type: () => TitleImageUpdateInput }) { type, path }: TitleImageUpdateInput,
    ): Promise<Title> {
        const title = await this.entityManager.findOneOrFail(Title, id);
        if (path) {
            title.chooseImage(type, path);
        } else {
            title.resetImage(type, await this.titleMetadataService.getDefaultImagePath(title, type));
        }
        await this.entityManager.flush();
        return title;
    }

    @Mutation(() => Title, { description: "Scans keep a chosen logo. It is also shown if the name was changed manually." })
    @AffectedEntity(Title)
    async updateTitleLogo(
        @Args("id", { type: () => ID }) id: string,
        @Args("input", { type: () => TitleLogoUpdateInput }) { language, path }: TitleLogoUpdateInput,
    ): Promise<Title> {
        const title = await this.entityManager.findOneOrFail(Title, id, { populate: ["translations"] });
        const translation = getOrCreateTranslation(this.entityManager, title, language);
        if (path) {
            translation.chooseLogo(await this.titleMetadataService.getLogo(title, path));
        } else {
            translation.resetLogo(await this.titleMetadataService.getDefaultLogo(title, language));
        }
        await this.entityManager.flush();
        return title;
    }

    @Mutation(() => Title, { description: "Scans keep a chosen thumbnail. It is also shown if the name was changed manually." })
    @AffectedEntity(Title)
    async updateTitleThumbnail(
        @Args("id", { type: () => ID }) id: string,
        @Args("input", { type: () => TitleThumbnailUpdateInput }) { language, path }: TitleThumbnailUpdateInput,
    ): Promise<Title> {
        const title = await this.entityManager.findOneOrFail(Title, id, { populate: ["translations"] });
        const translation = getOrCreateTranslation(this.entityManager, title, language);
        if (path) {
            translation.chooseThumbnail(path);
        } else {
            translation.resetThumbnail(await this.titleMetadataService.getDefaultThumbnail(title, language));
        }
        await this.entityManager.flush();
        return title;
    }

    @Mutation(() => Title, { description: "Assigns the title to an entry of the metadata source and loads it" })
    @AffectedEntity(Title)
    async matchTitle(@Args("id", { type: () => ID }) id: string, @Args("metadataId", { type: () => ID }) metadataId: string): Promise<Title> {
        const title = await this.entityManager.findOneOrFail(Title, id);
        await this.titleMetadataService.match(title, metadataId);
        return this.reload(title);
    }

    @Mutation(() => ID, {
        description:
            "Moves the only file of the title to a movie or series of the metadata source and returns its title. The previous title is deleted.",
    })
    @AffectedEntity(Title)
    async assignTitleToEntry(
        @Args("id", { type: () => ID }) id: string,
        @Args("input", { type: () => EntryAssignmentInput }) input: EntryAssignmentInput,
    ): Promise<string> {
        return this.titleAssignmentService.assignToEntry(id, input);
    }

    @Mutation(() => Boolean, { description: "Starts a scan that recognizes the title again, also if it was assigned manually" })
    @AffectedEntity(Title)
    async resetTitleMatch(@Args("id", { type: () => ID }) id: string): Promise<boolean> {
        await this.titleAssignmentService.reset(id);
        return true;
    }

    @Mutation(() => Title, { description: "Loads the metadata again. Keeps manual changes." })
    @AffectedEntity(Title)
    async refreshTitle(@Args("id", { type: () => ID }) id: string): Promise<Title> {
        return this.refresh(await this.entityManager.findOneOrFail(Title, id));
    }

    @Mutation(() => Title, { description: "Hides or shows the warnings about the current files. Changed files and new problems are always shown." })
    @AffectedEntity(Title)
    async updateIgnoredFileProblems(
        @Args("id", { type: () => ID }) id: string,
        @Args("isIgnored", { type: () => Boolean }) isIgnored: boolean,
    ): Promise<Title> {
        const title = await this.entityManager.findOneOrFail(Title, id);
        for (const { file, reason } of await this.titleListService.getFileProblems(title)) {
            file.ignoredFileProblem = isIgnored ? reason : null;
        }
        await this.entityManager.flush();
        return title;
    }

    @ResolveField(() => String, { description: "Falls back to English, the original name and the name from the path" })
    async name(@Parent() title: Title, @Args("language", { type: () => Language, defaultValue: Language.en }) language: Language): Promise<string> {
        const translations = await title.translations.loadItems();
        const getName = (wanted: Language) => translations.find((translation) => translation.language === wanted)?.name;
        return getName(language) || getName(Language.en) || title.originalName || title.detectedName;
    }

    @ResolveField(() => String, { nullable: true, description: "Falls back to English" })
    async overview(
        @Parent() title: Title,
        @Args("language", { type: () => Language, defaultValue: Language.en }) language: Language,
    ): Promise<string | null> {
        const translations = await title.translations.loadItems();
        const getOverview = (wanted: Language) => translations.find((translation) => translation.language === wanted)?.overview;
        return getOverview(language) || getOverview(Language.en) || null;
    }

    @ResolveField(() => Library)
    async library(@Parent() title: Title): Promise<Library> {
        return title.library.loadOrFail();
    }

    @ResolveField(() => [TitleTranslation])
    async translations(@Parent() title: Title): Promise<TitleTranslation[]> {
        return title.translations.loadItems();
    }

    @ResolveField(() => TitleRating, { nullable: true, description: "From the source that an admin chose, falls back to TMDB" })
    async mainRating(@Parent() title: Title): Promise<TitleRating | null> {
        return this.ratingsService.getMainRating(title);
    }

    @ResolveField(() => [TitleRating], { description: "From all sources, the main rating comes first" })
    async ratings(@Parent() title: Title): Promise<TitleRating[]> {
        return this.ratingsService.getRatings(title);
    }

    @ResolveField(() => RatingsProviderInfo, {
        nullable: true,
        description: "Must be named next to the ratings. `null` if all of them come from the metadata source.",
    })
    async ratingsProvider(@Parent() title: Title): Promise<RatingsProviderInfo | null> {
        return this.ratingsService.getProviderInfo(title);
    }

    @ResolveField(() => [TitleImage], {
        nullable: true,
        description: "Images in the metadata source, the best rated ones first. `null` if the title has no entry there.",
    })
    async availableImages(@Parent() title: Title, @Args("type", { type: () => TitleImageType }) type: TitleImageType): Promise<TitleImage[] | null> {
        const images = await this.titleMetadataService.getImages(title, type);
        const currentPath = title.getImagePath(type);
        return images && images.map((image) => ({ ...image, type, isCurrent: image.path === currentPath }));
    }

    @ResolveField(() => [TitleImage], {
        nullable: true,
        description: "Logos in the metadata source, the best rated ones first. `null` if the title has no entry there.",
    })
    async availableLogos(@Parent() title: Title, @Args("language", { type: () => Language }) language: Language): Promise<TitleImage[] | null> {
        const logos = await this.titleMetadataService.getLogos(title);
        const currentPath = (await title.translations.loadItems()).find((translation) => translation.language === language)?.logoPath;
        return logos && logos.map((logo) => ({ ...logo, type: "logo", isCurrent: logo.path === currentPath }));
    }

    @ResolveField(() => [TitleImage], {
        nullable: true,
        description: "Landscape images with text in the metadata source, the best rated ones first. `null` if the title has no entry there.",
    })
    async availableThumbnails(@Parent() title: Title, @Args("language", { type: () => Language }) language: Language): Promise<TitleImage[] | null> {
        const images = await this.titleMetadataService.getThumbnails(title);
        const currentPath = (await title.translations.loadItems()).find((translation) => translation.language === language)?.thumbnailPath;
        return images && images.map((image) => ({ ...image, type: "backdrop", isCurrent: image.path === currentPath }));
    }

    @ResolveField(() => [TitleImageType], { description: "Images that were uploaded instead of coming from the metadata source" })
    uploadedImages(@Parent() title: Title): TitleImageType[] {
        return Object.values(TitleImageType).filter((type) => isUploadedImage(title.getImagePath(type)));
    }

    @ResolveField(() => [Season])
    async seasons(
        @Parent() title: Title,
        @Args("includeMissing", {
            defaultValue: false,
            description: "Also returns seasons without a file that have already started, except for specials",
        })
        includeMissing: boolean,
    ): Promise<Season[]> {
        const seasons = await title.seasons.loadItems({ populate: ["episodes.files.episodes", "episodes.translations"] });
        return seasons.filter(({ number, episodes }) =>
            episodes.getItems().some((episode) => episode.files.length > 0 || (includeMissing && number > 0 && isMissing(episode))),
        );
    }

    @ResolveField(() => [Episode], { description: "All episodes of a series, also without a file, specials and those that have not aired yet" })
    async knownEpisodes(@Parent() title: Title): Promise<Episode[]> {
        return this.entityManager.find(
            Episode,
            { season: { title } },
            { populate: ["season", "translations"], orderBy: { season: { number: "asc" }, number: "asc" } },
        );
    }

    @ResolveField(() => [MediaFile])
    async files(@Parent() title: Title): Promise<MediaFile[]> {
        return title.files.loadItems();
    }

    @ResolveField(() => [TitleEdition], { description: "Editions of a movie that can be played, the normal one first. Empty for series." })
    async editions(@Parent() title: Title): Promise<TitleEdition[]> {
        if (title.type === TitleType.series) {
            return [];
        }
        return groupByEdition(await title.files.loadItems()).map(({ name, files: [{ durationMs, videoStreams }] }) => ({
            name,
            durationMs,
            quality: videoStreams[0] ? getVideoQuality(videoStreams[0]) : null,
        }));
    }

    @ResolveField(() => TitleFileSummary)
    async fileSummary(@Parent() title: Title): Promise<TitleFileSummary> {
        return this.titleListService.getFileSummary(title);
    }

    @ResolveField(() => Int, { description: "Episodes with a file" })
    async episodeCount(@Parent() title: Title): Promise<number> {
        return this.titleListService.getEpisodeCount(title);
    }

    @ResolveField(() => String, { nullable: true, description: "Order in the metadata source that the files follow instead of its seasons" })
    episodeOrderName(@Parent() title: Title): string | null {
        return title.episodeOrder?.name ?? null;
    }

    @ResolveField(() => Int, { description: "Aired episodes without a file, without specials" })
    async missingEpisodeCount(@Parent() title: Title): Promise<number> {
        return this.titleListService.getMissingEpisodeCount(title);
    }

    @ResolveField(() => [FileProblem], { description: "Files that don't fit to the movie or their episode" })
    async fileProblems(@Parent() title: Title): Promise<FileProblem[]> {
        return this.titleListService.getFileProblems(title);
    }

    @ResolveField(() => String, { nullable: true })
    posterUrl(@Parent() title: Title, @Args("width", { type: () => Int }) width: number): string | null {
        return this.getImageUrl(title, TitleImageType.poster, title.posterPath, width);
    }

    @ResolveField(() => String, { nullable: true })
    backdropUrl(@Parent() title: Title, @Args("width", { type: () => Int }) width: number): string | null {
        return this.getImageUrl(title, TitleImageType.backdrop, title.backdropPath, width);
    }

    @ResolveField(() => TitleLogo, { nullable: true, description: "Image with the name of the title in this language" })
    async logo(@Parent() title: Title, @Args("language", { type: () => Language }) language: Language): Promise<TitleLogo | null> {
        const logo = getTitleLogo(await title.translations.loadItems(), language);
        return logo && { ...logo, titleId: title.id, isUploaded: logo.isChosen && isUploadedImage(logo.path) };
    }

    @ResolveField(() => TitleThumbnail, { nullable: true, description: "Landscape image that contains the name of the title in this language" })
    async thumbnail(@Parent() title: Title, @Args("language", { type: () => Language }) language: Language): Promise<TitleThumbnail | null> {
        const thumbnail = getTitleThumbnail(await title.translations.loadItems(), language);
        return thumbnail && { ...thumbnail, titleId: title.id, isUploaded: thumbnail.isChosen && isUploadedImage(thumbnail.path) };
    }

    @ResolveField(() => TitleBadge, { nullable: true, description: "Why the title stands out. `null` for most titles." })
    async badge(@Parent() title: Title): Promise<TitleBadge | null> {
        return this.titleListService.getBadge(title);
    }

    private getImageUrl({ id }: Title, type: TitleImageType, path: string | null | undefined, width: number): string | null {
        return getImageUrl(this.config, `${id}/${type}`, path, width);
    }

    private async refresh(title: Title): Promise<Title> {
        await this.titleMetadataService.refresh(title.id, { loadMetadata: true });
        return this.reload(title);
    }

    private async reload({ id }: Title): Promise<Title> {
        // The metadata service changes the title with its own entity manager
        this.entityManager.clear();
        return this.entityManager.findOneOrFail(Title, id);
    }
}
