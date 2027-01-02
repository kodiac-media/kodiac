import { Field, ID, Int, ObjectType } from "@nestjs/graphql";

import { MatchSource } from "../entities/library.enums";
import type { TitleCandidate } from "../metadata/title-candidates.service";

@ObjectType()
export class MetadataCandidate implements TitleCandidate {
    @Field(() => ID)
    id: string;

    @Field()
    name: string;

    @Field()
    originalName: string;

    @Field(() => Int, { nullable: true })
    year: number | null;

    @Field(() => String, { nullable: true })
    overview: string | null;

    @Field(() => [MatchSource], { description: "AniDB, the search of the metadata source, or both" })
    sources: MatchSource[];

    posterPath: string | null;
}
