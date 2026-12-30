import { PaginatedResponseFactory } from "@dextinity/cms-api";
import { ObjectType } from "@nestjs/graphql";

import { Title } from "../entities/title.entity";

@ObjectType()
export class PaginatedTitles extends PaginatedResponseFactory.create(Title) {}
