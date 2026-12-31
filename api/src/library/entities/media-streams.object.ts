import { Field, Float, Int, ObjectType, registerEnumType } from "@nestjs/graphql";

export enum DynamicRange {
    sdr = "sdr",
    hdr10 = "hdr10",
    hlg = "hlg",
    dolbyVision = "dolbyVision",
}
registerEnumType(DynamicRange, { name: "DynamicRange" });

@ObjectType()
export class VideoStream {
    @Field(() => Int)
    index: number;

    @Field()
    codec: string;

    @Field(() => String, { nullable: true })
    profile?: string | null;

    @Field(() => Int)
    width: number;

    @Field(() => Int)
    height: number;

    @Field(() => Int)
    bitDepth: number;

    @Field(() => Float, { nullable: true })
    frameRate?: number | null;

    @Field(() => DynamicRange)
    dynamicRange: `${DynamicRange}`;
}

@ObjectType()
export class AudioStream {
    @Field(() => Int)
    index: number;

    @Field()
    codec: string;

    @Field(() => Int)
    channels: number;

    @Field(() => String, { nullable: true, description: "Language code from the file, usually ISO 639-2" })
    language?: string | null;

    @Field(() => String, { nullable: true })
    title?: string | null;

    @Field({ description: "Whether the track is played if users choose no other one" })
    isDefault: boolean;

    @Field({ description: "Whether clients leave the track out of the selection" })
    isHidden: boolean;
}

@ObjectType()
export class SubtitleStream {
    @Field(() => Int)
    index: number;

    @Field()
    codec: string;

    @Field(() => String, { nullable: true, description: "Language code from the file, usually ISO 639-2" })
    language?: string | null;

    @Field(() => String, { nullable: true })
    title?: string | null;

    @Field({ description: "Whether the track is shown if users choose no other one" })
    isDefault: boolean;

    @Field({ description: "Whether clients leave the track out of the selection" })
    isHidden: boolean;

    @Field()
    isForced: boolean;
}
