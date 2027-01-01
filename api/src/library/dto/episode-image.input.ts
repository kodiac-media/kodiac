import { IsNullable } from "@dextinity/cms-api";
import { Field, InputType } from "@nestjs/graphql";
import { IsEnum } from "class-validator";

import { EpisodeImageType } from "../entities/library.enums";
import { IsAvailableImagePath } from "./is-available-image-path";

@InputType()
export class EpisodeImageUpdateInput {
    @IsEnum(EpisodeImageType)
    @Field(() => EpisodeImageType)
    type: EpisodeImageType;

    @IsNullable()
    @IsAvailableImagePath()
    @Field(() => String, { nullable: true, description: "`path` of an available image. Uses the default image if empty." })
    path?: string | null;
}
