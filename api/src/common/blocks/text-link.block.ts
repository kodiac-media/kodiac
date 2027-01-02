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
import { LinkBlock } from "@src/common/blocks/link.block";
import { IsString } from "class-validator";

class TextLinkBlockData extends BlockData {
    @ChildBlock(LinkBlock)
    link: BlockDataInterface;

    @BlockField()
    textDe: string;

    @BlockField()
    textEn: string;
}

class TextLinkBlockInput extends BlockInput {
    @ChildBlockInput(LinkBlock)
    link: ExtractBlockInput<typeof LinkBlock>;

    @BlockField()
    @IsString()
    textDe: string;

    @BlockField()
    @IsString()
    textEn: string;

    transformToBlockData(): TextLinkBlockData {
        return blockInputToData(TextLinkBlockData, this);
    }
}

export const TextLinkBlock = createBlock(TextLinkBlockData, TextLinkBlockInput, "TextLink");
