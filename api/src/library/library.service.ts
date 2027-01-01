import type { MutationError } from "@dextinity/cms-api";
import { Injectable } from "@nestjs/common";
import { Field, ObjectType, registerEnumType } from "@nestjs/graphql";
import { MediaServiceClient, MediaServiceError } from "@src/media/media-service.client";

enum LibraryMutationErrorCode {
    folderNotFound = "folderNotFound",
    foldersOverlap = "foldersOverlap",
    mediaServiceUnavailable = "mediaServiceUnavailable",
}
registerEnumType(LibraryMutationErrorCode, {
    name: "LibraryMutationErrorCode",
    valuesMap: {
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
    constructor(private readonly mediaServiceClient: MediaServiceClient) {}

    async validateFolders(folders: string[]): Promise<LibraryMutationError[]> {
        if (folders.some((folder, index) => folders.slice(index + 1).some((otherFolder) => areNested(folder, otherFolder)))) {
            return [{ field: "folders", code: LibraryMutationErrorCode.foldersOverlap }];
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

/** A folder can also be below another one. */
export function haveSharedFolder(folders: string[], otherFolders: string[]): boolean {
    return folders.some((folder) => otherFolders.some((otherFolder) => areNested(folder, otherFolder)));
}

function areNested(folder: string, otherFolder: string): boolean {
    return `${folder}/`.startsWith(`${otherFolder}/`) || `${otherFolder}/`.startsWith(`${folder}/`);
}
