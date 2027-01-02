import { Field, Float, ObjectType } from "@nestjs/graphql";

import type { Language } from "../entities/library.enums";

@ObjectType()
export class TitleLogo {
    titleId: string;
    language: Language;
    path: string;

    @Field(() => Float, { description: "Width divided by height" })
    aspectRatio: number;

    @Field({ description: "Whether it was chosen or uploaded for this language, therefore scans keep it" })
    isChosen: boolean;

    @Field({ description: "Whether it was uploaded for this language" })
    isUploaded: boolean;
}
