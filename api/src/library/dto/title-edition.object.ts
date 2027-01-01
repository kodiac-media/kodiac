import { Field, Float, ObjectType } from "@nestjs/graphql";

import { VideoQuality } from "./title-file-summary.object";

@ObjectType()
export class TitleEdition {
    @Field({ description: "For example `Extended Edition`. Empty for the normal edition." })
    name: string;

    @Field(() => Float, { nullable: true })
    durationMs?: number | null;

    @Field(() => VideoQuality, { nullable: true, description: "Of the best file" })
    quality?: VideoQuality | null;
}
