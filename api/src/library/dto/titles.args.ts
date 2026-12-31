import { OffsetBasedPaginationArgs, SortDirection } from "@dextinity/cms-api";
import { ArgsType, Field } from "@nestjs/graphql";
import { Type } from "class-transformer";
import { IsEnum, IsOptional, IsString, ValidateNested } from "class-validator";

import { Language } from "../entities/library.enums";
import { TitleFilter } from "./title.filter";
import { TitleSort, TitleSortField } from "./title.sort";
import { VideoQuality } from "./title-file-summary.object";

@ArgsType()
export class TitlesArgs extends OffsetBasedPaginationArgs {
    @Field({ nullable: true })
    @IsOptional()
    @IsString()
    search?: string;

    @Field(() => TitleFilter, { nullable: true })
    @ValidateNested()
    @Type(() => TitleFilter)
    @IsOptional()
    filter?: TitleFilter;

    @Field(() => VideoQuality, { nullable: true, description: "Quality of the best file" })
    @IsOptional()
    @IsEnum(VideoQuality)
    quality?: VideoQuality;

    @Field({ nullable: true, description: "Name of a genre in any language" })
    @IsOptional()
    @IsString()
    genre?: string;

    @Field(() => Language, { defaultValue: Language.en, description: "Used to sort by name" })
    @IsEnum(Language)
    language: Language;

    @Field(() => [TitleSort], { defaultValue: [{ field: TitleSortField.sortName, direction: SortDirection.ASC }] })
    @ValidateNested({ each: true })
    @Type(() => TitleSort)
    sort: TitleSort[];
}
