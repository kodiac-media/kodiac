import { Field, ID, InputType } from "@nestjs/graphql";
import { IsEnum, IsNumberString, MaxLength } from "class-validator";

import { TitleType } from "../entities/library.enums";
import { EpisodesInput } from "./media-file-assignment.input";

@InputType()
export class EntryAssignmentInput extends EpisodesInput {
    @Field(() => TitleType)
    @IsEnum(TitleType)
    type: TitleType;

    @Field(() => ID, { description: "ID in the metadata source" })
    @IsNumberString({ no_symbols: true })
    @MaxLength(9)
    metadataId: string;
}
