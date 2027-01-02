import { BlockData, BlockField, BlockInput, blockInputToData, createBlock } from "@dextinity/cms-api";
import { IsBoolean } from "class-validator";

class PosterCardBlockData extends BlockData {
    @BlockField()
    showRating: boolean;

    @BlockField()
    showGenres: boolean;

    @BlockField()
    showBookmark: boolean;

    @BlockField()
    showProgress: boolean;

    @BlockField()
    showName: boolean;

    @BlockField()
    showYear: boolean;
}

class PosterCardBlockInput extends BlockInput {
    @BlockField()
    @IsBoolean()
    showRating: boolean;

    @BlockField()
    @IsBoolean()
    showGenres: boolean;

    @BlockField()
    @IsBoolean()
    showBookmark: boolean;

    @BlockField()
    @IsBoolean()
    showProgress: boolean;

    @BlockField()
    @IsBoolean()
    showName: boolean;

    @BlockField()
    @IsBoolean()
    showYear: boolean;

    transformToBlockData(): PosterCardBlockData {
        return blockInputToData(PosterCardBlockData, this);
    }
}

export const PosterCardBlock = createBlock(PosterCardBlockData, PosterCardBlockInput, {
    name: "PosterCard",
    description: "What the cards of a title row or title grid show.",
});
