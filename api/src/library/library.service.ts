import type { MutationError } from "@dextinity/cms-api";
import { EntityManager } from "@mikro-orm/postgresql";
import { Injectable } from "@nestjs/common";
import { Field, ObjectType, registerEnumType } from "@nestjs/graphql";
import { MediaServiceClient, MediaServiceError } from "@src/media/media-service.client";

import { Library } from "./entities/library.entity";

enum LibraryMutationErrorCode {
    folderInUse = "folderInUse",
    folderNotFound = "folderNotFound",
    foldersOverlap = "foldersOverlap",
    mediaServiceUnavailable = "mediaServiceUnavailable",
}
registerEnumType(LibraryMutationErrorCode, {
    name: "LibraryMutationErrorCode",
    valuesMap: {
        folderInUse: { description: "A folder, a folder above or a folder below belongs to another library" },
        foldersOverlap: { description: "A folder is the same as another one or is below it" },
    },
});

@ObjectType()
export class LibraryMutationError implements MutationError {
    @Field({ nullable: true })
    field?: string;

    @Field(() => LibraryMutationErrorCode)
    code: LibraryMutationErrorCode;
}

@Injectable()
export class LibraryService {
    constructor(
        private readonly entityManager: EntityManager,
        private readonly mediaServiceClient: MediaServiceClient,
    ) {}

    async validateFolders(folders: string[], currentLibrary?: Library): Promise<LibraryMutationError[]> {
        if (folders.some((folder, index) => folders.slice(index + 1).some((otherFolder) => areNested(folder, otherFolder)))) {
            return [{ field: "folders", code: LibraryMutationErrorCode.foldersOverlap }];
        }

        const libraries = await this.entityManager.findAll(Library);
        const usedFolders = libraries.filter(({ id }) => id !== currentLibrary?.id).flatMap((library) => library.folders);
        if (folders.some((folder) => usedFolders.some((usedFolder) => areNested(usedFolder, folder)))) {
            return [{ field: "folders", code: LibraryMutationErrorCode.folderInUse }];
        }

        try {
            await Promise.all(folders.map((folder) => this.mediaServiceClient.listFolders(folder)));
        } catch (error) {
            if (!(error instanceof MediaServiceError)) {
                throw error;
            }
            const isWrongFolder = error.status === 400 || error.status === 404;
            return isWrongFolder
                ? [{ field: "folders", code: LibraryMutationErrorCode.folderNotFound }]
                : [{ code: LibraryMutationErrorCode.mediaServiceUnavailable }];
        }
        return [];
    }
}

function areNested(folder: string, otherFolder: string): boolean {
    return `${folder}/`.startsWith(`${otherFolder}/`) || `${otherFolder}/`.startsWith(`${folder}/`);
}
