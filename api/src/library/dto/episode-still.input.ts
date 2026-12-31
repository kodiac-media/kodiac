import { IsNullable } from "@dextinity/cms-api";
import { Field, InputType } from "@nestjs/graphql";

import { IsAvailableImagePath } from "./is-available-image-path";

@InputType()
export class EpisodeStillUpdateInput {
    @IsNullable()
    @IsAvailableImagePath()
    @Field(() => String, { nullable: true, description: "`path` of an available image. Uses the image from the metadata source if empty." })
    path?: string | null;
}
