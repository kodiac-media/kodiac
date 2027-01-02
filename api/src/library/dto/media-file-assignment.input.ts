import { Field, ID, InputType, Int } from "@nestjs/graphql";
import { ArrayMaxSize, ArrayUnique, IsInt, IsOptional, IsUUID, Max, Min } from "class-validator";

const MAX_NUMBER = 9999;

@InputType({ isAbstract: true })
export class EpisodesInput {
    @Field(() => Int, { nullable: true, description: "Required for series" })
    @IsOptional()
    @IsInt()
    @Min(0)
    @Max(MAX_NUMBER)
    season?: number | null;

    @Field(() => [Int], { defaultValue: [], description: "At least one for series, empty for movies" })
    @IsInt({ each: true })
    @Min(0, { each: true })
    @Max(MAX_NUMBER, { each: true })
    @ArrayUnique()
    @ArrayMaxSize(20)
    episodes: number[];
}

@InputType()
export class MediaFileAssignmentInput extends EpisodesInput {
    @Field(() => ID)
    @IsUUID()
    titleId: string;
}
