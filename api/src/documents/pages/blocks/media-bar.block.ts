import {
    BlockData,
    BlockDataInterface,
    BlockField,
    BlockInput,
    blockInputToData,
    ChildBlock,
    ChildBlockInput,
    createBlock,
    ExtractBlockInput,
} from "@dextinity/cms-api";
import { IsBoolean, IsEnum, IsInt, IsOptional, Max, Min } from "class-validator";

import { TitleSelectionBlock } from "./title-selection.block";

export enum MediaBarTextPosition {
    top = "top",
    middle = "middle",
    bottom = "bottom",
}

class MediaBarBlockData extends BlockData {
    @ChildBlock(TitleSelectionBlock)
    selection: BlockDataInterface;

    @BlockField()
    changesAutomatically: boolean;

    @BlockField()
    secondsPerTitle: number;

    @BlockField()
    showReason: boolean;

    @BlockField()
    showRating: boolean;

    @BlockField()
    showDetails: boolean;

    @BlockField()
    showOverview: boolean;

    @BlockField()
    showThumbnails: boolean;

    // Without a value, it is `bottom`
    @BlockField({ type: "enum", enum: MediaBarTextPosition, nullable: true })
    textPosition?: MediaBarTextPosition;

    // Without a value, it is `true`
    @BlockField({ nullable: true })
    showLogo?: boolean;
}

class MediaBarBlockInput extends BlockInput {
    @ChildBlockInput(TitleSelectionBlock)
    selection: ExtractBlockInput<typeof TitleSelectionBlock>;

    @BlockField()
    @IsBoolean()
    changesAutomatically: boolean;

    @BlockField()
    @IsInt()
    @Min(4)
    @Max(60)
    secondsPerTitle: number;

    @BlockField()
    @IsBoolean()
    showReason: boolean;

    @BlockField()
    @IsBoolean()
    showRating: boolean;

    @BlockField()
    @IsBoolean()
    showDetails: boolean;

    @BlockField()
    @IsBoolean()
    showOverview: boolean;

    @BlockField()
    @IsBoolean()
    showThumbnails: boolean;

    @BlockField({ type: "enum", enum: MediaBarTextPosition, nullable: true })
    @IsOptional()
    @IsEnum(MediaBarTextPosition)
    textPosition?: MediaBarTextPosition;

    @BlockField({ nullable: true })
    @IsOptional()
    @IsBoolean()
    showLogo?: boolean;

    transformToBlockData(): MediaBarBlockData {
        return blockInputToData(MediaBarBlockData, this);
    }
}

export const MediaBarBlock = createBlock(MediaBarBlockData, MediaBarBlockInput, "MediaBar");
