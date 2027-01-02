import { Field, Int, ObjectType } from "@nestjs/graphql";
import { TranscodingQuality } from "@src/settings/entities/settings.enums";

@ObjectType()
export class TranscodingGpu {
    @Field()
    id: string;

    @Field()
    name: string;
}

@ObjectType()
export class TranscodingSettings {
    @Field()
    isVideoAllowed: boolean;

    @Field()
    isAudioAllowed: boolean;

    @Field(() => String, { nullable: true, description: "`cpu` or the ID of a GPU. Null if a GPU is used when there is one." })
    device?: string | null;

    @Field(() => TranscodingQuality)
    quality: TranscodingQuality;

    @Field(() => Int, { description: "Highest resolution of transcoded videos" })
    maxHeight: number;

    @Field(() => Int, { nullable: true, description: "Number of videos that are transcoded at the same time. Null for the default of the device." })
    maxVideos?: number | null;
}
