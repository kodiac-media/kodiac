import { Field, InputType } from "@nestjs/graphql";
import { IsString, MaxLength } from "class-validator";

const MAX_LENGTH = 100;

@InputType()
export class MediaFileEditionInput {
    @Field({ description: "For example `Extended Edition`. Empty for the normal edition." })
    @IsString()
    @MaxLength(MAX_LENGTH)
    edition: string;
}
