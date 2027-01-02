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
import { IsEnum } from "class-validator";

import { TextLinkBlock } from "./text-link.block";

enum CallToActionVariant {
    contained = "contained",
    outlined = "outlined",
    text = "text",
}

class CallToActionBlockData extends BlockData {
    @ChildBlock(TextLinkBlock)
    textLink: BlockDataInterface;

    @BlockField({ type: "enum", enum: CallToActionVariant })
    variant: CallToActionVariant;
}

class CallToActionBlockInput extends BlockInput {
    @ChildBlockInput(TextLinkBlock)
    textLink: ExtractBlockInput<typeof TextLinkBlock>;

    @BlockField({ type: "enum", enum: CallToActionVariant })
    @IsEnum(CallToActionVariant)
    variant: CallToActionVariant;

    transformToBlockData(): CallToActionBlockData {
        return blockInputToData(CallToActionBlockData, this);
    }
}

export const CallToActionBlock = createBlock(CallToActionBlockData, CallToActionBlockInput, "CallToAction");
