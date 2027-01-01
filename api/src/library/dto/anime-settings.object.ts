import { Field, Int, ObjectType } from "@nestjs/graphql";

@ObjectType()
export class AnimeSettings {
    @Field({ description: "Scans recognize anime with the names of AniDB" })
    isAnimeListUsed: boolean;

    @Field(() => Int, { description: "Names that are stored" })
    animeNameCount: number;

    @Field(() => Date, { nullable: true, description: "Last successful update of the names" })
    animeListLoadedAt?: Date | null;

    @Field(() => Date, { nullable: true, description: "AniDB allows one request per day. Missing if an update is already possible." })
    nextAnimeListUpdateAt?: Date | null;
}
