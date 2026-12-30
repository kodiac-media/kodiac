import { IsNullable } from "@dextinity/cms-api";
import { Field, InputType } from "@nestjs/graphql";
import { Type } from "class-transformer";
import { IsEnum, IsString, ValidateNested } from "class-validator";

import { Language } from "../entities/library.enums";

@InputType()
export class TitleTranslationInput {
    @IsEnum(Language)
    @Field(() => Language)
    language: Language;

    @IsNullable()
    @IsString()
    @Field(() => String, { nullable: true, description: "Uses the name from the metadata source if empty" })
    name?: string | null;

    @IsNullable()
    @IsString()
    @Field(() => String, { nullable: true, description: "Uses the overview from the metadata source if empty" })
    overview?: string | null;
}

@InputType()
export class TitleUpdateInput {
    @ValidateNested({ each: true })
    @Type(() => TitleTranslationInput)
    @Field(() => [TitleTranslationInput])
    translations: TitleTranslationInput[];
}
