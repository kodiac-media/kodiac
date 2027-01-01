import { OffsetBasedPaginationArgs, SortDirection } from "@dextinity/cms-api";
import { ArgsType, Field } from "@nestjs/graphql";
import { Type } from "class-transformer";
import { IsBoolean, IsEnum, IsOptional, IsString, ValidateNested } from "class-validator";

import { Genre, Language } from "../entities/library.enums";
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

    @Field(() => [VideoQuality], { nullable: true, description: "The best file has one of these qualities" })
    @IsOptional()
    @IsEnum(VideoQuality, { each: true })
    qualities?: VideoQuality[];

    @Field(() => [Genre], { nullable: true, description: "The title has at least one of these genres" })
    @IsOptional()
    @IsEnum(Genre, { each: true })
    genres?: Genre[];

    @Field({ nullable: true, description: "Whether aired episodes have no file. Movies and specials never have missing episodes." })
    @IsOptional()
    @IsBoolean()
    hasMissingEpisodes?: boolean;

    @Field({ nullable: true, description: "Whether there is a file that can be read. Series need an episode with such a file." })
    @IsOptional()
    @IsBoolean()
    isPlayable?: boolean;

    @Field(() => Language, { defaultValue: Language.en, description: "Used to sort by name" })
    @IsEnum(Language)
    language: Language;

    @Field(() => [TitleSort], { defaultValue: [{ field: TitleSortField.sortName, direction: SortDirection.ASC }] })
    @ValidateNested({ each: true })
    @Type(() => TitleSort)
    sort: TitleSort[];
}
