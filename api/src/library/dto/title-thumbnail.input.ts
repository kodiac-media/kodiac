import { Field, InputType } from "@nestjs/graphql";
import { IsEnum } from "class-validator";

import { Language } from "../entities/library.enums";
import { ImageUpdateInput } from "./image.input";

@InputType()
export class TitleThumbnailUpdateInput extends ImageUpdateInput {
    @IsEnum(Language)
    @Field(() => Language)
    language: Language;
}
