import { Field, Float, Int, ObjectType, registerEnumType } from "@nestjs/graphql";

import { DynamicRange } from "../entities/media-streams.object";

/** From worst to best */
export enum VideoQuality {
    sd = "sd",
    hd = "hd",
    fullHd = "fullHd",
    uhd = "uhd",
}
registerEnumType(VideoQuality, {
    name: "VideoQuality",
    valuesMap: { hd: { description: "720p" }, fullHd: { description: "1080p" }, uhd: { description: "4K" } },
});

@ObjectType({ description: "What the files of a title have to offer" })
export class TitleFileSummary {
    @Field(() => Int)
    count: number;

    @Field(() => Float, { description: "Size of all files in bytes" })
    size: number;

    @Field(() => VideoQuality, { nullable: true, description: "Of the best file" })
    quality: VideoQuality | null;

    @Field(() => DynamicRange, { nullable: true, description: "Of the best file" })
    dynamicRange: DynamicRange | null;

    @Field(() => [String], { description: "Language codes from the files, usually ISO 639-2. The most frequent one comes first." })
    audioLanguages: string[];
}
