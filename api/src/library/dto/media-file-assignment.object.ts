import { Field, Int, ObjectType } from "@nestjs/graphql";

import { Title } from "../entities/title.entity";

@ObjectType()
export class MediaFileAssignment {
    @Field(() => Title)
    title: Title;

    @Field(() => Int, { nullable: true })
    season: number | null;

    @Field(() => [Int])
    episodes: number[];
}
