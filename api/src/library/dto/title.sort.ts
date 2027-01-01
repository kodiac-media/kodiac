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
    rating = "rating",
    random = "random",
    randomOfDay = "randomOfDay",
}
registerEnumType(TitleSortField, {
    name: "TitleSortField",
    valuesMap: {
        sortName: { description: "Name in the requested language" },
        size: { description: "Size of all files" },
        rating: {
            description:
                "Rating of TMDB, because all titles can have it. Few votes count less. Titles without a rating are last when sorting descending.",
        },
        random: { description: "Different for every request" },
        randomOfDay: { description: "The same for every request on one day, in the time zone of the settings" },
    },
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
