import { BlockData, BlockField, BlockInput, blockInputToData, createBlock } from "@dextinity/cms-api";
import { Spacing } from "@src/common/blocks/space.block";
import { Genre } from "@src/library/entities/library.enums";
import { IsEnum, IsOptional, IsString, IsUUID, MaxLength } from "class-validator";

import { TitleKind } from "./title-selection.block";

const MAX_HEADING_LENGTH = 80;

export enum TitleGridSorting {
    name = "name",
    newest = "newest",
    bestRated = "bestRated",
    year = "year",
}

class TitleGridBlockData extends BlockData {
    // Without a value, all of them. Movies and series don't contain anime.
    @BlockField({ type: "enum", enum: TitleKind, nullable: true })
    kind?: TitleKind;

    @BlockField({ type: "string", nullable: true })
    libraryId?: string;

    @BlockField({ type: "enum", enum: Genre, nullable: true })
    genre?: Genre;

    @BlockField({ type: "enum", enum: TitleGridSorting })
    sorting: TitleGridSorting;

    // Without a value, the site only shows the number of titles
    @BlockField({ nullable: true })
    headingDe?: string;

    @BlockField({ nullable: true })
    headingEn?: string;

    @BlockField({ type: "enum", enum: Spacing, nullable: true })
    spaceBelow?: Spacing;
}

class TitleGridBlockInput extends BlockInput {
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

    @BlockField({ type: "enum", enum: TitleGridSorting })
    @IsEnum(TitleGridSorting)
    sorting: TitleGridSorting;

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

    transformToBlockData(): TitleGridBlockData {
        return blockInputToData(TitleGridBlockData, this);
    }
}

export const TitleGridBlock = createBlock(TitleGridBlockData, TitleGridBlockInput, {
    name: "TitleGrid",
    description: "Grid of all titles that fit the selection, such as all movies. Stores only the selection, the site loads the titles.",
});
