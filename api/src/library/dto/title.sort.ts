import { SortDirection } from "@dextinity/cms-api";
import { Field, InputType, registerEnumType } from "@nestjs/graphql";
import { IsEnum } from "class-validator";

export enum TitleSortField {
    sortName = "sortName",
    type = "type",
    year = "year",
    size = "size",
    metadataStatus = "metadataStatus",
    library_name = "library_name",
    createdAt = "createdAt",
    updatedAt = "updatedAt",
    id = "id",
}
registerEnumType(TitleSortField, {
    name: "TitleSortField",
    valuesMap: { sortName: { description: "Name in the requested language" }, size: { description: "Size of all files" } },
});

@InputType()
export class TitleSort {
    @Field(() => TitleSortField)
    @IsEnum(TitleSortField)
    field: TitleSortField;

    @Field(() => SortDirection, { defaultValue: SortDirection.ASC })
    @IsEnum(SortDirection)
    direction: SortDirection = SortDirection.ASC;
}
