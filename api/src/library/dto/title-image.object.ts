import { Field, Int, ObjectType } from "@nestjs/graphql";

import type { ImageType, TitleImage as TitleImageInterface } from "../metadata/metadata-provider";

@ObjectType()
export class TitleImage implements TitleImageInterface {
    type: ImageType;

    @Field({ description: "Identifies the image in the metadata source" })
    path: string;

    @Field(() => String, { nullable: true, description: "ISO 639-1 code of the text in the image, `null` without text" })
    language: string | null;

    @Field(() => Int, { description: "Of the original" })
    width: number;

    @Field(() => Int, { description: "Of the original" })
    height: number;

    @Field({ description: "Whether the image is in use" })
    isCurrent: boolean;
}
