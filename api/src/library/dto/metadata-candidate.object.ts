import { Field, ID, Int, ObjectType } from "@nestjs/graphql";

import type { MetadataCandidate as MetadataCandidateInterface } from "../metadata/metadata-provider";

@ObjectType()
export class MetadataCandidate implements MetadataCandidateInterface {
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

    posterPath: string | null;
}
