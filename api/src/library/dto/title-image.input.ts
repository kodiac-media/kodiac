import { IsNullable } from "@dextinity/cms-api";
import { Field, InputType } from "@nestjs/graphql";
import { IsEnum, Matches } from "class-validator";

import { TitleImageType } from "../entities/library.enums";

@InputType()
export class TitleImageUpdateInput {
    @IsEnum(TitleImageType)
    @Field(() => TitleImageType)
    type: TitleImageType;

    // Part of a URL that is loaded, so it must not lead to another path. Uploaded images have hyphens, unlike those of TMDB.
    @IsNullable()
    @Matches(/^\/\w+\.\w+$/)
    @Field(() => String, { nullable: true, description: "`path` of an available image. Uses the image from the metadata source if empty." })
    path?: string | null;
}
