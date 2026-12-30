import type { MutationError } from "@dextinity/cms-api";
import { EntityManager } from "@mikro-orm/postgresql";
import { Injectable } from "@nestjs/common";
import { Field, ObjectType, registerEnumType } from "@nestjs/graphql";
import { MediaServiceClient, MediaServiceError } from "@src/media/media-service.client";

import { Library } from "./entities/library.entity";

enum LibraryMutationErrorCode {
    folderInUse = "folderInUse",
    folderNotFound = "folderNotFound",
    mediaServiceUnavailable = "mediaServiceUnavailable",
}
registerEnumType(LibraryMutationErrorCode, {
    name: "LibraryMutationErrorCode",
    valuesMap: { folderInUse: { description: "The folder, a folder above or a folder below belongs to another library" } },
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

    async validateFolder(folder: string, currentLibrary?: Library): Promise<LibraryMutationError[]> {
        const libraries = await this.entityManager.findAll(Library);
        const isInUse = libraries.some((library) => library.id !== currentLibrary?.id && areNested(library.folder, folder));
        if (isInUse) {
            return [{ field: "folder", code: LibraryMutationErrorCode.folderInUse }];
        }

        try {
            await this.mediaServiceClient.listFolders(folder);
        } catch (error) {
            if (!(error instanceof MediaServiceError)) {
                throw error;
            }
            const isWrongFolder = error.status === 400 || error.status === 404;
            return isWrongFolder
                ? [{ field: "folder", code: LibraryMutationErrorCode.folderNotFound }]
                : [{ code: LibraryMutationErrorCode.mediaServiceUnavailable }];
        }
        return [];
    }
}

function areNested(folder: string, otherFolder: string): boolean {
    return `${folder}/`.startsWith(`${otherFolder}/`) || `${otherFolder}/`.startsWith(`${folder}/`);
}
