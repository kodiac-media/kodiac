import {
    BlockData,
    BlockDataInterface,
    BlockField,
    BlockInput,
    blockInputToData,
    ChildBlock,
    ChildBlockInput,
    createBlock,
    createBlocksBlock,
    ExtractBlockInput,
} from "@dextinity/cms-api";
import { CallToActionListBlock } from "@src/common/blocks/call-to-action-list.block";
import { LinkListBlock } from "@src/common/blocks/link-list.block";
import { RichTextBlock } from "@src/common/blocks/rich-text.block";
import { IsBoolean, IsOptional } from "class-validator";

import { LanguageSwitchBlock } from "./language-switch.block";
import { LogoBlock, LogoBlockData } from "./logo.block";
import { MenuBlock } from "./menu.block";
import { SearchBlock } from "./search.block";
import { ThemeSwitchBlock } from "./theme-switch.block";

const HeaderBlocksBlock = createBlocksBlock(
    {
        supportedBlocks: {
            logo: LogoBlock,
            menu: MenuBlock,
            richtext: RichTextBlock,
            callToActionList: CallToActionListBlock,
            linkList: LinkListBlock,
            languageSwitch: LanguageSwitchBlock,
            search: SearchBlock,
            themeSwitch: ThemeSwitchBlock,
        },
    },
    "HeaderBlocks",
);

class HeaderContentBlockData extends BlockData {
    // Only applies to pages that start with a large image
    @BlockField()
    overlaysImage: boolean;

    // Headers that were saved before this option existed don't contain it
    @BlockField({ nullable: true })
    isSticky?: boolean;

    @ChildBlock(HeaderBlocksBlock)
    blocks: BlockDataInterface;
}

class HeaderContentBlockInput extends BlockInput {
    @BlockField()
    @IsBoolean()
    overlaysImage: boolean;

    @BlockField({ nullable: true })
    @IsOptional()
    @IsBoolean()
    isSticky?: boolean;

    @ChildBlockInput(HeaderBlocksBlock)
    blocks: ExtractBlockInput<typeof HeaderBlocksBlock>;

    transformToBlockData(): HeaderContentBlockData {
        return blockInputToData(HeaderContentBlockData, this);
    }
}

export const HeaderContentBlock = createBlock(HeaderContentBlockData, HeaderContentBlockInput, "HeaderContent");

/** Also returns the images of hidden blocks */
export function getHeaderImagePaths(block: BlockDataInterface): string[] {
    const imagePath = block instanceof LogoBlockData ? (block as LogoBlockData).imagePath : undefined;
    const childPaths = block.childBlocksInfo().flatMap((child) => getHeaderImagePaths(child.block));
    return imagePath ? [imagePath, ...childPaths] : childPaths;
}
