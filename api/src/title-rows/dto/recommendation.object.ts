import { Field, ObjectType } from "@nestjs/graphql";
import { Title } from "@src/library/entities/title.entity";

@ObjectType()
export class Recommendation {
    @Field(() => Title, { description: "The title that the user has watched last" })
    basedOn: Title;

    @Field(() => [Title], { description: "Similar titles that the user has not started, the best one first" })
    titles: Title[];
}
