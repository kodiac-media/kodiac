import { Field, Float, ObjectType } from "@nestjs/graphql";

import type { Language } from "../entities/library.enums";

@ObjectType()
export class TitleLogo {
    titleId: string;
    language: Language;
    path: string;

    @Field(() => Float, { description: "Width divided by height" })
    aspectRatio: number;
}
