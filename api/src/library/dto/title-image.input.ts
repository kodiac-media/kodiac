import { Field, InputType } from "@nestjs/graphql";
import { IsEnum } from "class-validator";

import { TitleImageType } from "../entities/library.enums";
import { ImageUpdateInput } from "./image.input";

@InputType()
export class TitleImageUpdateInput extends ImageUpdateInput {
    @IsEnum(TitleImageType)
    @Field(() => TitleImageType)
    type: TitleImageType;
}
