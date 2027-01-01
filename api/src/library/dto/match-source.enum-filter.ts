import { createEnumFilter } from "@dextinity/cms-api";
import { InputType } from "@nestjs/graphql";

import { MatchSource } from "../entities/library.enums";

@InputType()
export class MatchSourceEnumFilter extends createEnumFilter(MatchSource) {}
