import { Field, InputType } from "@nestjs/graphql";
import { IsNotEmpty, IsOptional, IsString } from "class-validator";

@InputType()
export class MetadataSettingsInput {
    @Field(() => String, { nullable: true, description: "`null` removes the token" })
    @IsOptional()
    @IsString()
    @IsNotEmpty()
    tmdbAccessToken: string | null;
}
