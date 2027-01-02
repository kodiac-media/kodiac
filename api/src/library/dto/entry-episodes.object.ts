import { Field, Int, ObjectType } from "@nestjs/graphql";

@ObjectType()
export class EntryEpisode {
    @Field(() => Int)
    season: number;

    @Field(() => Int)
    number: number;

    @Field(() => String, { nullable: true, description: "Falls back to English" })
    name: string | null;
}

@ObjectType()
export class EntryEpisodes {
    @Field(() => [EntryEpisode])
    episodes: EntryEpisode[];

    @Field(() => EntryEpisode, { nullable: true, description: "Its name is part of the file name" })
    suggestion: EntryEpisode | null;
}
