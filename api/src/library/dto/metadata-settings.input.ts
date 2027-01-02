import { Field, InputType } from "@nestjs/graphql";
import { IsBoolean, IsNotEmpty, IsOptional, IsString } from "class-validator";

@InputType()
export class MetadataSettingsInput {
    @Field(() => String, { nullable: true, description: "`null` removes the token, without a value it stays the same" })
    @IsOptional()
    @IsString()
    @IsNotEmpty()
    tmdbAccessToken?: string | null;

    @Field()
    @IsBoolean()
    storeImages: boolean;

    @Field()
    @IsBoolean()
    isAnimeListUsed: boolean;
}
