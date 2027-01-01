import { Field, ObjectType } from "@nestjs/graphql";

@ObjectType()
export class RatingsProviderInfo {
    @Field()
    name: string;

    @Field()
    url: string;
}
