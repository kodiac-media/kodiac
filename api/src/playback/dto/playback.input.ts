import { Field, Float, ID, InputType, Int } from "@nestjs/graphql";
import { Type } from "class-transformer";
import { IsInt, IsNumber, IsOptional, IsString, IsUUID, Max, Min, ValidateNested } from "class-validator";

import { PlaybackDeviceInput } from "./playback-device.input";

// Highest value of the database column, more than 24 days
const MAX_MILLISECONDS = 2 ** 31 - 1;

@InputType()
export class StartPlaybackInput {
    @Field(() => ID, { description: "ID of a movie or an episode" })
    @IsUUID()
    itemId: string;

    @Field(() => PlaybackDeviceInput)
    @ValidateNested()
    @Type(() => PlaybackDeviceInput)
    device: PlaybackDeviceInput;

    @Field(() => ID, { nullable: true, description: "Keeps the file, for example when only the audio track changes" })
    @IsOptional()
    @IsUUID()
    fileId?: string;

    @Field(() => Int, { nullable: true, description: "Index of the stream in the file. Defaults to the default track." })
    @IsOptional()
    @IsInt()
    audioStreamIndex?: number;
}

@InputType()
export class RenewPlaybackInput {
    @Field()
    @IsString()
    token: string;
}

@InputType()
export class PlaybackProgressInput {
    @Field(() => ID, { description: "ID of a movie or an episode" })
    @IsUUID()
    itemId: string;

    @Field(() => Float)
    @IsNumber()
    @Min(0)
    @Max(MAX_MILLISECONDS)
    positionMs: number;

    @Field(() => Float)
    @IsNumber()
    @Min(1)
    @Max(MAX_MILLISECONDS)
    durationMs: number;
}
