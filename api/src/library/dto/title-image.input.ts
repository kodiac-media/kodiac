import { IsNullable } from "@dextinity/cms-api";
import { Field, InputType } from "@nestjs/graphql";
import { IsEnum } from "class-validator";

import { TitleImageType } from "../entities/library.enums";
import { IsAvailableImagePath } from "./is-available-image-path";

@InputType()
export class TitleImageUpdateInput {
    @IsEnum(TitleImageType)
    @Field(() => TitleImageType)
    type: TitleImageType;

    @IsNullable()
    @IsAvailableImagePath()
    @Field(() => String, { nullable: true, description: "`path` of an available image. Uses the image from the metadata source if empty." })
    path?: string | null;
}
