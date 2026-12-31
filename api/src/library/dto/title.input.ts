import { IsNullable } from "@dextinity/cms-api";
import { Field, InputType, Int } from "@nestjs/graphql";
import { Type } from "class-transformer";
import { ArrayUnique, IsEnum, IsInt, IsString, Max, Min, ValidateNested } from "class-validator";

import { Genre } from "../entities/library.enums";
import { TranslationInput } from "./translation.input";

@InputType()
export class TitleUpdateInput {
    @ValidateNested({ each: true })
    @Type(() => TranslationInput)
    @Field(() => [TranslationInput])
    translations: TranslationInput[];

    @IsEnum(Genre, { each: true })
    @ArrayUnique()
    @Field(() => [Genre], { description: "Uses the genres from the metadata source if empty" })
    genres: Genre[];

    @IsNullable()
    @IsInt()
    @Min(1800)
    @Max(2200)
    @Field(() => Int, { nullable: true, description: "Uses the year from the metadata source if empty" })
    year?: number | null;

    @IsNullable()
    @IsString()
    @Field(() => String, { nullable: true, description: "Sorts by the name without article if empty" })
    sortName?: string | null;
}
