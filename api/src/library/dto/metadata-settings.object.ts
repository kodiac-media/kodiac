import { Field, ObjectType } from "@nestjs/graphql";

@ObjectType()
export class MetadataSettings {
    @Field({ description: "The token itself cannot be read" })
    hasTmdbAccessToken: boolean;

    @Field({ description: "Keep posters and backgrounds in the blob storage" })
    storeImages: boolean;
}
