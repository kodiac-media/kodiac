import { Field, InputType } from "@nestjs/graphql";
import { IsEnum, IsNotEmpty, IsOptional, IsString } from "class-validator";

import { RatingSource } from "../entities/library.enums";

@InputType()
export class RatingSettingsInput {
    @Field(() => String, { nullable: true, description: "`null` removes the key, without a value it stays the same" })
    @IsOptional()
    @IsString()
    @IsNotEmpty()
    mdblistApiKey?: string | null;

    @Field(() => RatingSource)
    @IsEnum(RatingSource)
    mainRatingSource: RatingSource;
}
