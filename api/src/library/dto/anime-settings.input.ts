import { Field, InputType } from "@nestjs/graphql";
import { IsBoolean } from "class-validator";

@InputType()
export class AnimeSettingsInput {
    @Field()
    @IsBoolean()
    isAnimeListUsed: boolean;
}
