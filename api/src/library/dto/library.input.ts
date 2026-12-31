import { Field, InputType } from "@nestjs/graphql";
import { Transform } from "class-transformer";
import { ArrayNotEmpty, IsEnum, IsNotEmpty, IsString } from "class-validator";

import { LibraryType } from "../entities/library.enums";

@InputType()
export class LibraryInput {
    @IsNotEmpty()
    @IsString()
    @Field()
    name: string;

    @IsEnum(LibraryType)
    @Field(() => LibraryType)
    type: LibraryType;

    @ArrayNotEmpty()
    @IsNotEmpty({ each: true })
    @IsString({ each: true })
    @Transform(({ value }) => (Array.isArray(value) ? value.map(normalizeFolder) : value))
    @Field(() => [String], { description: "Relative to the media root" })
    folders: string[];
}

function normalizeFolder(folder: unknown): unknown {
    return typeof folder === "string" ? folder.split("/").filter(Boolean).join("/") : folder;
}
