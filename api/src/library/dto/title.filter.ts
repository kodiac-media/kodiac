import { DateTimeFilter, IdFilter, ManyToOneFilter, NumberFilter } from "@dextinity/cms-api";
import { Field, InputType } from "@nestjs/graphql";
import { Type } from "class-transformer";
import { IsOptional, ValidateNested } from "class-validator";

import { MatchSourceEnumFilter } from "./match-source.enum-filter";
import { MetadataStatusEnumFilter } from "./metadata-status.enum-filter";
import { TitleTypeEnumFilter } from "./title-type.enum-filter";

@InputType()
export class TitleFilter {
    @Field(() => IdFilter, { nullable: true })
    @ValidateNested()
    @IsOptional()
    @Type(() => IdFilter)
    id?: IdFilter;

    @Field(() => ManyToOneFilter, { nullable: true })
    @ValidateNested()
    @IsOptional()
    @Type(() => ManyToOneFilter)
    library?: ManyToOneFilter;

    @Field(() => TitleTypeEnumFilter, { nullable: true })
    @ValidateNested()
    @IsOptional()
    @Type(() => TitleTypeEnumFilter)
    type?: TitleTypeEnumFilter;

    @Field(() => NumberFilter, { nullable: true })
    @ValidateNested()
    @IsOptional()
    @Type(() => NumberFilter)
    year?: NumberFilter;

    @Field(() => MetadataStatusEnumFilter, { nullable: true })
    @ValidateNested()
    @IsOptional()
    @Type(() => MetadataStatusEnumFilter)
    metadataStatus?: MetadataStatusEnumFilter;

    @Field(() => MatchSourceEnumFilter, { nullable: true })
    @ValidateNested()
    @IsOptional()
    @Type(() => MatchSourceEnumFilter)
    matchSource?: MatchSourceEnumFilter;

    @Field(() => DateTimeFilter, { nullable: true })
    @ValidateNested()
    @IsOptional()
    @Type(() => DateTimeFilter)
    createdAt?: DateTimeFilter;

    @Field(() => DateTimeFilter, { nullable: true })
    @ValidateNested()
    @IsOptional()
    @Type(() => DateTimeFilter)
    updatedAt?: DateTimeFilter;

    @Field(() => [TitleFilter], { nullable: true })
    @Type(() => TitleFilter)
    @ValidateNested({ each: true })
    @IsOptional()
    and?: TitleFilter[];

    @Field(() => [TitleFilter], { nullable: true })
    @Type(() => TitleFilter)
    @ValidateNested({ each: true })
    @IsOptional()
    or?: TitleFilter[];
}
