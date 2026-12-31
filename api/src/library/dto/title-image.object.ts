import { Field, Int, ObjectType } from "@nestjs/graphql";

import type { TitleImageType } from "../entities/library.enums";
import type { TitleImage as TitleImageInterface } from "../metadata/metadata-provider";

@ObjectType()
export class TitleImage implements TitleImageInterface {
    type: TitleImageType;

    @Field({ description: "Identifies the image in the metadata source" })
    path: string;

    @Field(() => String, { nullable: true, description: "ISO 639-1 code of the text in the image, `null` without text" })
    language: string | null;

    @Field(() => Int, { description: "Of the original" })
    width: number;

    @Field(() => Int, { description: "Of the original" })
    height: number;

    @Field({ description: "Whether the title uses the image" })
    isCurrent: boolean;
}
