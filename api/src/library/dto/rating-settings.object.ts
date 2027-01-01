import { Field, ObjectType } from "@nestjs/graphql";

import { RatingSource } from "../entities/library.enums";

@ObjectType()
export class RatingSettings {
    @Field({ description: "The key itself cannot be read" })
    hasMdblistApiKey: boolean;

    @Field(() => RatingSource, { description: "Titles without this rating use the one of TMDB" })
    mainRatingSource: RatingSource;
}
