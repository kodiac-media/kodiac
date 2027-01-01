import { Field, InputType } from "@nestjs/graphql";
import { Type } from "class-transformer";
import { ValidateNested } from "class-validator";

import { TranslationInput } from "./translation.input";

@InputType()
export class EpisodeUpdateInput {
    @ValidateNested({ each: true })
    @Type(() => TranslationInput)
    @Field(() => [TranslationInput])
    translations: TranslationInput[];
}
