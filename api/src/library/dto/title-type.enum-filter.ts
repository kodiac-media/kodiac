import { createEnumFilter } from "@dextinity/cms-api";
import { InputType } from "@nestjs/graphql";

import { TitleType } from "../entities/library.enums";

@InputType()
export class TitleTypeEnumFilter extends createEnumFilter(TitleType) {}
