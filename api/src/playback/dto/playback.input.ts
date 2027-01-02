import { Field, Float, ID, InputType, Int } from "@nestjs/graphql";
import { Type } from "class-transformer";
import { IsIn, IsInt, IsNumber, IsOptional, IsString, IsUUID, Max, MaxLength, Min, ValidateNested } from "class-validator";

import { CONVERTED_HEIGHTS } from "../decide-playback";
import { PlaybackDeviceInput } from "./playback-device.input";

// Highest value of the database column, more than 24 days
const MAX_MILLISECONDS = 2 ** 31 - 1;
const MAX_EDITION_LENGTH = 100;

@InputType()
export class StartPlaybackInput {
    @Field(() => ID, { description: "ID of a movie or an episode" })
    @IsUUID()
    itemId: string;

    @Field(() => PlaybackDeviceInput)
    @ValidateNested()
    @Type(() => PlaybackDeviceInput)
    device: PlaybackDeviceInput;

    @Field(() => String, {
        nullable: true,
        description: "Name of the edition of a movie, empty for the normal one. Defaults to the last watched edition.",
    })
    @IsOptional()
    @IsString()
    @MaxLength(MAX_EDITION_LENGTH)
    edition?: string;

    @Field(() => ID, { nullable: true, description: "Keeps the file, for example when only the audio track changes" })
    @IsOptional()
    @IsUUID()
    fileId?: string;

    @Field(() => Int, { nullable: true, description: "Index of the stream in the file. Defaults to the default track." })
    @IsOptional()
    @IsInt()
    audioStreamIndex?: number;

    @Field(() => Int, {
        nullable: true,
        description: "One of `selectableHeights`. Ignored if the original is not larger, and missing for the original quality.",
    })
    @IsOptional()
    @IsIn(CONVERTED_HEIGHTS)
    maxHeight?: number;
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

    @Field({ defaultValue: "", description: "Edition of the file that is played. Empty for the normal one and for episodes." })
    @IsString()
    @MaxLength(MAX_EDITION_LENGTH)
    edition: string = "";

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
