import { Field, InputType } from "@nestjs/graphql";
import { Transform } from "class-transformer";
import { IsEnum, IsNotEmpty, IsString } from "class-validator";

import { LibraryType } from "../entities/library.enums";

@InputType()
export class LibraryUpdateInput {
    @IsNotEmpty()
    @IsString()
    @Field()
    name: string;

    @IsNotEmpty()
    @IsString()
    @Transform(({ value }) => (typeof value === "string" ? value.split("/").filter(Boolean).join("/") : value))
    @Field({ description: "Relative to the media root" })
    folder: string;
}

@InputType()
export class LibraryInput extends LibraryUpdateInput {
    @IsEnum(LibraryType)
    @Field(() => LibraryType)
    type: LibraryType;
}
