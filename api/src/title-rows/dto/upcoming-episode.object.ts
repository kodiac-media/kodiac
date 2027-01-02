import { Field, ObjectType } from "@nestjs/graphql";
import { Episode } from "@src/library/entities/episode.entity";
import { Title } from "@src/library/entities/title.entity";

@ObjectType()
export class UpcomingEpisode {
    @Field(() => Title)
    title: Title;

    @Field(() => Episode)
    episode: Episode;
}
