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
import { Spacing } from "@src/common/blocks/space.block";
import { IsBoolean, IsEnum, IsOptional, IsString, MaxLength } from "class-validator";

import { PosterCardBlock } from "./poster-card.block";
import { TitleSelectionBlock } from "./title-selection.block";

const MAX_HEADING_LENGTH = 80;

export enum TitleRowContent {
    titles = "titles",
    continueWatching = "continueWatching",
    watchlist = "watchlist",
    recommendation = "recommendation",
    upcomingEpisodes = "upcomingEpisodes",
}

class TitleRowBlockData extends BlockData {
    @BlockField({ type: "enum", enum: TitleRowContent })
    content: TitleRowContent;

    // Only for `titles`
    @ChildBlock(TitleSelectionBlock)
    selection: BlockDataInterface;

    // Only for `titles`
    @BlockField()
    showRanks: boolean;

    // Only for cards with a poster. Without a value, the site shows what helps to discover titles.
    @ChildBlock(PosterCardBlock, { nullable: true })
    card?: BlockDataInterface;

    // Without a value, the site shows a heading that fits the content
    @BlockField({ nullable: true })
    headingDe?: string;

    @BlockField({ nullable: true })
    headingEn?: string;

    // Part of the row, because a space block would stay when the site hides an empty row
    @BlockField({ type: "enum", enum: Spacing, nullable: true })
    spaceBelow?: Spacing;
}

class TitleRowBlockInput extends BlockInput {
    @BlockField({ type: "enum", enum: TitleRowContent })
    @IsEnum(TitleRowContent)
    content: TitleRowContent;

    @ChildBlockInput(TitleSelectionBlock)
    selection: ExtractBlockInput<typeof TitleSelectionBlock>;

    @BlockField()
    @IsBoolean()
    showRanks: boolean;

    @ChildBlockInput(PosterCardBlock, { nullable: true })
    card?: ExtractBlockInput<typeof PosterCardBlock>;

    @BlockField({ nullable: true })
    @IsOptional()
    @IsString()
    @MaxLength(MAX_HEADING_LENGTH)
    headingDe?: string;

    @BlockField({ nullable: true })
    @IsOptional()
    @IsString()
    @MaxLength(MAX_HEADING_LENGTH)
    headingEn?: string;

    @BlockField({ type: "enum", enum: Spacing, nullable: true })
    @IsOptional()
    @IsEnum(Spacing)
    spaceBelow?: Spacing;

    transformToBlockData(): TitleRowBlockData {
        return blockInputToData(TitleRowBlockData, this);
    }
}

export const TitleRowBlock = createBlock(TitleRowBlockData, TitleRowBlockInput, {
    name: "TitleRow",
    description: "Row of titles to browse. Stores only what it shows, the site loads the titles. Is hidden while there are none.",
});
