import { OffsetBasedPaginationArgs, SortDirection } from "@dextinity/cms-api";
import { ArgsType, Field } from "@nestjs/graphql";
import { Type } from "class-transformer";
import { IsOptional, IsString, ValidateNested } from "class-validator";

import { TitleFilter } from "./title.filter";
import { TitleSort, TitleSortField } from "./title.sort";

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

    @Field(() => [TitleSort], { defaultValue: [{ field: TitleSortField.sortName, direction: SortDirection.ASC }] })
    @ValidateNested({ each: true })
    @Type(() => TitleSort)
    sort: TitleSort[];
}
