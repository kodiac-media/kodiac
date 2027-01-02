import { PageTreeNodeBaseCreateInput, PageTreeNodeBaseUpdateInput } from "@dextinity/cms-api";
import { Field, InputType } from "@nestjs/graphql";
import { IsEnum, IsOptional } from "class-validator";

import { PageTreeNodeIcon } from "../page-tree-node-icon";

@InputType("PageTreeNodeCreateInput") // name must not be changed in the app
export class PageTreeNodeCreateInput extends PageTreeNodeBaseCreateInput {
    @Field(() => PageTreeNodeIcon, { nullable: true })
    @IsOptional()
    @IsEnum(PageTreeNodeIcon)
    icon?: PageTreeNodeIcon;
}

@InputType("PageTreeNodeUpdateInput") // name must not be changed in the app
export class PageTreeNodeUpdateInput extends PageTreeNodeBaseUpdateInput {
    @Field(() => PageTreeNodeIcon, { nullable: true })
    @IsOptional()
    @IsEnum(PageTreeNodeIcon)
    icon?: PageTreeNodeIcon;
}
