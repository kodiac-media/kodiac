import { AffectedEntity, RequiredPermission } from "@dextinity/cms-api";
import { EntityManager, raw } from "@mikro-orm/postgresql";
import { Args, Field, Float, ID, Int, Mutation, ObjectType, Parent, Query, ResolveField, Resolver } from "@nestjs/graphql";
import { MediaServiceClient, MediaServiceError } from "@src/media/media-service.client";

import { LibraryInput, LibraryUpdateInput } from "./dto/library.input";
import { Library } from "./entities/library.entity";
import { MediaFile } from "./entities/media-file.entity";
import { Title } from "./entities/title.entity";
import { LibraryMutationError, LibraryService } from "./library.service";
import { LibraryScanService } from "./scan/library-scan.service";

const MAX_PROBLEM_FILES = 500;
const MAX_RECENT_TITLES = 20;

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
        const errors = await this.libraryService.validateFolder(input.folder);
        if (errors.length > 0) {
            return { errors };
        }

        const library = this.entityManager.create(Library, { ...input });
        await this.entityManager.flush();
        return { library: await this.startScan(library), errors };
    }

    @Mutation(() => LibraryPayload)
    @AffectedEntity(Library)
    async updateLibrary(
        @Args("id", { type: () => ID }) id: string,
        @Args("input", { type: () => LibraryUpdateInput }) input: LibraryUpdateInput,
    ): Promise<LibraryPayload> {
        const library = await this.entityManager.findOneOrFail(Library, id);
        const errors = await this.libraryService.validateFolder(input.folder, library);
        if (errors.length > 0) {
            return { errors };
        }

        library.assign({ ...input, updatedAt: new Date() });
        await this.entityManager.flush();
        return { library, errors };
    }

    @Mutation(() => Boolean, { description: "Deletes the library with its titles. The files stay on the disk." })
    @AffectedEntity(Library)
    async deleteLibrary(@Args("id", { type: () => ID }) id: string): Promise<boolean> {
        const library = await this.entityManager.findOneOrFail(Library, id);
        this.entityManager.remove(library);
        await this.entityManager.flush();
        return true;
    }

    @Mutation(() => Library, { description: "Starts a scan in the background" })
    @AffectedEntity(Library)
    async scanLibrary(@Args("id", { type: () => ID }) id: string): Promise<Library> {
        return this.startScan(await this.entityManager.findOneOrFail(Library, id));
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

    @ResolveField(() => [Title], { description: `Titles with a poster, the last added first. At most ${MAX_RECENT_TITLES}.` })
    async recentTitles(@Parent() library: Library, @Args("limit", { type: () => Int }) limit: number): Promise<Title[]> {
        return this.entityManager.find(
            Title,
            { library, posterPath: { $ne: null } },
            { orderBy: { createdAt: "desc", id: "asc" }, limit: Math.min(Math.max(limit, 0), MAX_RECENT_TITLES) },
        );
    }

    @ResolveField(() => Int)
    async problemCount(@Parent() library: Library): Promise<number> {
        return library.files.loadCount({ where: { problem: { $ne: null } } });
    }

    @ResolveField(() => [MediaFile], { description: `At most ${MAX_PROBLEM_FILES} files that could not be added` })
    async problemFiles(@Parent() library: Library): Promise<MediaFile[]> {
        return this.entityManager.find(MediaFile, { library, problem: { $ne: null } }, { orderBy: { path: "asc" }, limit: MAX_PROBLEM_FILES });
    }

    private async startScan(library: Library): Promise<Library> {
        await this.libraryScanService.start(library);
        return this.entityManager.refreshOrFail(library);
    }
}
