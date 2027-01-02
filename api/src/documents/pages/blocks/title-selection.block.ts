import { BlockData, BlockField, BlockInput, blockInputToData, createBlock } from "@dextinity/cms-api";
import { Genre } from "@src/library/entities/library.enums";
import { ArrayMaxSize, IsEnum, IsInt, IsOptional, IsUUID, Max, Min } from "class-validator";

const MAX_TITLES = 30;

export enum TitleSelectionSource {
    newest = "newest",
    bestRated = "bestRated",
    random = "random",
    manual = "manual",
}

export enum TitleKind {
    movies = "movies",
    series = "series",
    anime = "anime",
}

export enum RandomTitlesChange {
    daily = "daily",
    everyVisit = "everyVisit",
}

class TitleSelectionBlockData extends BlockData {
    @BlockField({ type: "enum", enum: TitleSelectionSource })
    source: TitleSelectionSource;

    // Only for `manual`, in the order in which the site shows them
    @BlockField({ type: "string", array: true })
    titleIds: string[];

    // Without a value, all of them. Movies and series don't contain anime.
    @BlockField({ type: "enum", enum: TitleKind, nullable: true })
    kind?: TitleKind;

    @BlockField({ type: "string", nullable: true })
    libraryId?: string;

    @BlockField({ type: "enum", enum: Genre, nullable: true })
    genre?: Genre;

    @BlockField()
    count: number;

    // Only for `random`. Without a value, it is `daily`.
    @BlockField({ type: "enum", enum: RandomTitlesChange, nullable: true })
    randomChange?: RandomTitlesChange;
}

class TitleSelectionBlockInput extends BlockInput {
    @BlockField({ type: "enum", enum: TitleSelectionSource })
    @IsEnum(TitleSelectionSource)
    source: TitleSelectionSource;

    @BlockField({ type: "string", array: true })
    @IsUUID(undefined, { each: true })
    @ArrayMaxSize(MAX_TITLES)
    titleIds: string[];

    @BlockField({ type: "enum", enum: TitleKind, nullable: true })
    @IsOptional()
    @IsEnum(TitleKind)
    kind?: TitleKind;

    @BlockField({ type: "string", nullable: true })
    @IsOptional()
    @IsUUID()
    libraryId?: string;

    @BlockField({ type: "enum", enum: Genre, nullable: true })
    @IsOptional()
    @IsEnum(Genre)
    genre?: Genre;

    @BlockField()
    @IsInt()
    @Min(1)
    @Max(MAX_TITLES)
    count: number;

    @BlockField({ type: "enum", enum: RandomTitlesChange, nullable: true })
    @IsOptional()
    @IsEnum(RandomTitlesChange)
    randomChange?: RandomTitlesChange;

    transformToBlockData(): TitleSelectionBlockData {
        return blockInputToData(TitleSelectionBlockData, this);
    }
}

/** Decides which titles a block shows. The site loads them, so that they are always up to date. */
export const TitleSelectionBlock = createBlock(TitleSelectionBlockData, TitleSelectionBlockInput, "TitleSelection");
