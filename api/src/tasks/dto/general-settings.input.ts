import { Field, InputType } from "@nestjs/graphql";
import { IsTimeZone } from "class-validator";

@InputType()
export class GeneralSettingsInput {
    @Field()
    @IsTimeZone()
    timeZone: string;
}
