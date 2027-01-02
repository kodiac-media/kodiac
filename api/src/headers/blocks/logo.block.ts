import { BlockData, BlockField, BlockInput, blockInputToData, createBlock } from "@dextinity/cms-api";
import { UPLOADED_IMAGE_PATH } from "@src/library/uploaded-image";
import { IsNumber, IsOptional, IsPositive, Matches } from "class-validator";

export class LogoBlockData extends BlockData {
    // Without a value, the site shows the logo of Kodiac
    @BlockField({ nullable: true })
    imagePath?: string;

    // Width divided by height
    @BlockField({ nullable: true })
    aspectRatio?: number;
}

class LogoBlockInput extends BlockInput {
    @BlockField({ nullable: true })
    @IsOptional()
    @Matches(UPLOADED_IMAGE_PATH)
    imagePath?: string;

    @BlockField({ nullable: true })
    @IsOptional()
    @IsNumber()
    @IsPositive()
    aspectRatio?: number;

    transformToBlockData(): LogoBlockData {
        return blockInputToData(LogoBlockData, this);
    }
}

export const LogoBlock = createBlock(LogoBlockData, LogoBlockInput, "Logo");
