import { Field, InputType } from "@nestjs/graphql";
import { IsBoolean, IsOptional, IsString, MaxLength, MinLength } from "class-validator";

const MIN_PASSWORD_LENGTH = 8;
const MAX_LENGTH = 200;

@InputType()
export class JellyfinSettingsInput {
    @Field()
    @IsBoolean()
    isEnabled: boolean;

    @Field(() => String, { nullable: true })
    @IsOptional()
    @IsString()
    @MaxLength(MAX_LENGTH)
    username?: string | null;

    @Field(() => String, { nullable: true, description: "`null` removes the password, without a value it stays the same" })
    @IsOptional()
    @IsString()
    @MinLength(MIN_PASSWORD_LENGTH)
    @MaxLength(MAX_LENGTH)
    password?: string | null;
}
