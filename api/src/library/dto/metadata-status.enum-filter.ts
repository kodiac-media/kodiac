import { createEnumFilter } from "@dextinity/cms-api";
import { InputType } from "@nestjs/graphql";

import { MetadataStatus } from "../entities/library.enums";

@InputType()
export class MetadataStatusEnumFilter extends createEnumFilter(MetadataStatus) {}
