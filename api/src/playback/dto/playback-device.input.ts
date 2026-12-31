import { Field, InputType, Int } from "@nestjs/graphql";
import { Type } from "class-transformer";
import { IsArray, IsBoolean, IsInt, IsOptional, IsString, Min, ValidateNested } from "class-validator";

@InputType()
export class DeviceVideoCodecInput {
    @Field({ description: "Name of the codec in ffmpeg, for example `h264`" })
    @IsString()
    codec: string;

    @Field(() => [String], { description: "Names of the profiles in ffmpeg, for example `High 10`" })
    @IsArray()
    @IsString({ each: true })
    profiles: string[];

    @Field(() => Int)
    @IsInt()
    @Min(1)
    maxBitDepth: number;

    @Field(() => Int)
    @IsInt()
    @Min(1)
    maxWidth: number;

    @Field(() => Int)
    @IsInt()
    @Min(1)
    maxHeight: number;

    @Field(() => [Int], { defaultValue: [], description: "Profiles of Dolby Vision without a picture for other devices, for example 5" })
    @IsArray()
    @IsInt({ each: true })
    dolbyVisionProfiles: number[] = [];
}

@InputType()
export class DeviceAudioCodecInput {
    @Field({ description: "Name of the codec in ffmpeg, for example `aac`" })
    @IsString()
    codec: string;

    @Field(() => Int, { description: "Channels that the device can decode, even if it has fewer speakers" })
    @IsInt()
    @Min(1)
    maxChannels: number;
}

@InputType()
export class DeviceFormatInput {
    @Field(() => [DeviceVideoCodecInput])
    @IsArray()
    @ValidateNested({ each: true })
    @Type(() => DeviceVideoCodecInput)
    video: DeviceVideoCodecInput[];

    @Field(() => [DeviceAudioCodecInput])
    @IsArray()
    @ValidateNested({ each: true })
    @Type(() => DeviceAudioCodecInput)
    audio: DeviceAudioCodecInput[];
}

@InputType()
export class DeviceFileFormatInput extends DeviceFormatInput {
    @Field({ description: "`mp4`, `webm`, `matroska` or the name of the format in ffmpeg" })
    @IsString()
    container: string;
}

@InputType()
export class PlaybackDeviceInput {
    @Field(() => [DeviceFileFormatInput], { description: "Files that the device plays unchanged" })
    @IsArray()
    @ValidateNested({ each: true })
    @Type(() => DeviceFileFormatInput)
    files: DeviceFileFormatInput[];

    @Field(() => DeviceFormatInput, { nullable: true, description: "Formats that the device plays in HLS with fMP4 segments" })
    @IsOptional()
    @ValidateNested()
    @Type(() => DeviceFormatInput)
    hls?: DeviceFormatInput;

    @Field(() => Int, { description: "Channels of the connected speakers" })
    @IsInt()
    @Min(1)
    outputChannels: number;

    @Field({ description: "Whether the device can switch between the audio tracks of a file" })
    @IsBoolean()
    canSelectAudioTrack: boolean;
}
