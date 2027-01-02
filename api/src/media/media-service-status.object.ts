import { Field, ObjectType, registerEnumType } from "@nestjs/graphql";

export enum VideoCodec {
    h264 = "h264",
    hevc = "hevc",
}
registerEnumType(VideoCodec, { name: "VideoCodec" });

@ObjectType()
export class VideoEncoder {
    @Field()
    name: string;

    @Field(() => VideoCodec)
    codec: `${VideoCodec}`;

    @Field()
    hardware: boolean;
}

@ObjectType()
export class TranscodingGpu {
    @Field()
    id: string;

    @Field()
    name: string;
}

@ObjectType()
export class MediaServiceStatus {
    @Field()
    version: string;

    @Field()
    ffmpegVersion: string;

    @Field(() => [VideoEncoder])
    videoEncoders: VideoEncoder[];

    @Field(() => [TranscodingGpu])
    gpus: TranscodingGpu[];
}
