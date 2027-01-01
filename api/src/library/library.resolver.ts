import { AffectedEntity, RequiredPermission } from "@dextinity/cms-api";
import { EntityManager, raw, ref } from "@mikro-orm/postgresql";
import { Args, Field, Float, ID, Int, Mutation, ObjectType, Parent, Query, ResolveField, Resolver } from "@nestjs/graphql";
import { MediaServiceClient, MediaServiceError } from "@src/media/media-service.client";

import { LibraryInput } from "./dto/library.input";
import { hasSameFiles, Library } from "./entities/library.entity";
import { MediaFile } from "./entities/media-file.entity";
import { Title } from "./entities/title.entity";
import { LibraryMutationError, LibraryService } from "./library.service";
import { LibraryScanService } from "./scan/library-scan.service";
import { TitleService } from "./title.service";

const MAX_PROBLEM_FILES = 500;
const MAX_BANNER_TITLES = 60;

@ObjectType()
class LibraryPayload {
    @Field(() => Library, { nullable: true })
    library?: Library;

    @Field(() => [LibraryMutationError])
    errors: LibraryMutationError[];
}

@Resolver(() => Library)
@RequiredPermission(["library"], { skipScopeCheck: true })
export class LibraryResolver {
    constructor(
        private readonly entityManager: EntityManager,
        private readonly libraryService: LibraryService,
        private readonly libraryScanService: LibraryScanService,
        private readonly mediaServiceClient: MediaServiceClient,
        private readonly titleService: TitleService,
    ) {}

    @Query(() => Library)
    @AffectedEntity(Library)
    async library(@Args("id", { type: () => ID }) id: string): Promise<Library> {
        return this.entityManager.findOneOrFail(Library, id);
    }

    @Query(() => [Library])
    async libraries(): Promise<Library[]> {
        return this.entityManager.findAll(Library, { orderBy: { name: "asc" } });
    }

    @Query(() => [String], {
        nullable: true,
        description:
            "Names of the folders in a folder below the media root. Empty if the folder does not exist, `null` if the media service cannot be reached.",
    })
    async mediaFolders(@Args("parent", { defaultValue: "" }) parent: string): Promise<string[] | null> {
        try {
            return await this.mediaServiceClient.listFolders(parent);
        } catch (error) {
            return error instanceof MediaServiceError && error.status !== undefined && error.status < 500 ? [] : null;
        }
    }

    @Mutation(() => LibraryPayload, { description: "Creates a library and starts its first scan" })
    async createLibrary(@Args("input", { type: () => LibraryInput }) input: LibraryInput): Promise<LibraryPayload> {
        const errors = await this.libraryService.validateFolders(input.folders);
        if (errors.length > 0) {
            return { errors };
        }

        const library = this.entityManager.create(Library, { ...input });
        await this.entityManager.flush();
        return { library: await this.startScan(library), errors };
    }

    @Mutation(() => LibraryPayload, { description: "Starts a scan if the type or folders change" })
    @AffectedEntity(Library)
    async updateLibrary(
        @Args("id", { type: () => ID }) id: string,
        @Args("input", { type: () => LibraryInput }) input: LibraryInput,
    ): Promise<LibraryPayload> {
        const library = await this.entityManager.findOneOrFail(Library, id);
        const errors = await this.libraryService.validateFolders(input.folders);
        if (errors.length > 0) {
            return { errors };
        }

        const needsScan = !hasSameFiles(input, library);
        library.assign({ ...input, updatedAt: new Date() });
        await this.entityManager.flush();
        return { library: needsScan ? await this.startScan(library) : library, errors };
    }

    @Mutation(() => Boolean, { description: "Deletes the library with its titles. The files stay on the disk." })
    @AffectedEntity(Library)
    async deleteLibrary(@Args("id", { type: () => ID }) id: string): Promise<boolean> {
        const library = await this.entityManager.findOneOrFail(Library, id);
        this.entityManager.remove(library);
        await this.entityManager.flush();
        return true;
    }

    @Mutation(() => Library, { description: "Starts a scan in the background, also of other libraries with the same folders" })
    @AffectedEntity(Library)
    async scanLibrary(@Args("id", { type: () => ID }) id: string): Promise<Library> {
        const library = await this.entityManager.findOneOrFail(Library, id);
        await this.libraryScanService.startWithSharedFolders(library);
        return this.entityManager.refreshOrFail(library);
    }

    @Mutation(() => Library, { description: "Without a title, the banner follows the last added title" })
    @AffectedEntity(Library)
    async updateLibraryBanner(
        @Args("id", { type: () => ID }) id: string,
        @Args("titleId", { type: () => ID, nullable: true }) titleId?: string | null,
    ): Promise<Library> {
        const library = await this.entityManager.findOneOrFail(Library, id);
        library.bannerTitle = titleId ? ref(await this.entityManager.findOneOrFail(Title, { id: titleId, library })) : null;
        await this.entityManager.flush();
        return library;
    }

    @ResolveField(() => Int)
    async titleCount(@Parent() library: Library): Promise<number> {
        return library.titles.loadCount();
    }

    @ResolveField(() => Float, { description: "Size of all files in bytes" })
    async fileSize(@Parent() library: Library): Promise<number> {
        const [{ size }] = await this.entityManager
            .createQueryBuilder(MediaFile)
            .select(raw("coalesce(sum(size), 0) as size"))
            .where({ library })
            .execute<[{ size: string }]>("all");
        return Number(size);
    }

    @ResolveField(() => Title, { nullable: true, description: "Its backdrop is the banner. The chosen title, otherwise the last added one." })
    async bannerTitle(@Parent() library: Library): Promise<Title | null> {
        const chosenTitle = await library.bannerTitle?.load();
        if (chosenTitle?.backdropPath) {
            return chosenTitle;
        }
        const [lastTitle] = await this.findBannerTitles(library, { limit: 1 });
        return lastTitle ?? null;
    }

    @ResolveField(() => Boolean)
    hasChosenBanner(@Parent() library: Library): boolean {
        return Boolean(library.bannerTitle);
    }

    @ResolveField(() => [Title], { description: `At most ${MAX_BANNER_TITLES} titles with a backdrop, the last added first` })
    async bannerTitles(@Parent() library: Library, @Args("search", { nullable: true }) search?: string): Promise<Title[]> {
        return this.findBannerTitles(library, { search, limit: MAX_BANNER_TITLES });
    }

    @ResolveField(() => Int)
    async problemCount(@Parent() library: Library): Promise<number> {
        return library.files.loadCount({ where: { problem: { $ne: null } } });
    }

    @ResolveField(() => [MediaFile], { description: `At most ${MAX_PROBLEM_FILES} files that could not be added` })
    async problemFiles(@Parent() library: Library): Promise<MediaFile[]> {
        return this.entityManager.find(MediaFile, { library, problem: { $ne: null } }, { orderBy: { path: "asc" }, limit: MAX_PROBLEM_FILES });
    }

    private async findBannerTitles(library: Library, { search, limit }: { search?: string; limit: number }): Promise<Title[]> {
        return this.entityManager.find(
            Title,
            { $and: [{ library, backdropPath: { $ne: null } }, ...(search ? [this.titleService.getSearchQuery(search)] : [])] },
            { orderBy: { createdAt: "desc", id: "asc" }, limit },
        );
    }

    private async startScan(library: Library): Promise<Library> {
        await this.libraryScanService.start(library);
        return this.entityManager.refreshOrFail(library);
    }
}
