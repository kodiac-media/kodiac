import { Field, InputType, Int } from "@nestjs/graphql";
import { TranscodingQuality } from "@src/settings/entities/settings.enums";
import { IsBoolean, IsEnum, IsIn, IsInt, IsOptional, Matches, Max, Min } from "class-validator";

import { CONVERTED_HEIGHTS } from "../decide-playback";

@InputType()
export class TranscodingSettingsInput {
    @Field()
    @IsBoolean()
    isVideoAllowed: boolean;

    @Field()
    @IsBoolean()
    isAudioAllowed: boolean;

    @Field(() => String, { nullable: true })
    @IsOptional()
    @Matches(/^(cpu|GPU-[0-9a-f-]{1,64}|pci-[0-9a-f:.]{1,32})$/)
    device?: string | null;

    @Field(() => TranscodingQuality)
    @IsEnum(TranscodingQuality)
    quality: TranscodingQuality;

    @Field(() => Int)
    @IsIn(CONVERTED_HEIGHTS)
    maxHeight: number;

    @Field(() => Int, { nullable: true })
    @IsOptional()
    @IsInt()
    @Min(1)
    @Max(8)
    maxVideos?: number | null;
}
