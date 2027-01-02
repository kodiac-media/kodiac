import { Field, Int, ObjectType } from "@nestjs/graphql";

@ObjectType()
export class JellyfinSettings {
    @Field({ description: "Whether Jellyfin apps can connect" })
    isEnabled: boolean;

    @Field(() => String, { nullable: true })
    username?: string | null;

    @Field({ description: "The password itself cannot be read" })
    hasPassword: boolean;

    @Field(() => Int, { description: "Devices that are signed in" })
    deviceCount: number;
}
