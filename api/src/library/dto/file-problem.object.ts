import { Field, ObjectType } from "@nestjs/graphql";

import { FileProblemReason } from "../entities/library.enums";
import { MediaFile } from "../entities/media-file.entity";

@ObjectType()
export class FileProblem {
    @Field(() => MediaFile)
    file: MediaFile;

    @Field(() => FileProblemReason)
    reason: FileProblemReason;

    @Field({ description: "An admin has hidden the warning" })
    isIgnored: boolean;
}
