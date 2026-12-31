import { RequiredPermission } from "@dextinity/cms-api";
import { Inject } from "@nestjs/common";
import { Args, Int, Parent, ResolveField, Resolver } from "@nestjs/graphql";
import type { Config } from "@src/config/config";
import { CONFIG } from "@src/config/config.module";

import { TitleImage } from "./dto/title-image.object";

@Resolver(() => TitleImage)
@RequiredPermission(["library"], { skipScopeCheck: true })
export class TitleImageResolver {
    constructor(@Inject(CONFIG) private readonly config: Config) {}

    @ResolveField(() => String)
    url(@Parent() { type, path }: TitleImage, @Args("width", { type: () => Int }) width: number): string {
        return `${this.config.apiUrl}/title-images/candidates/${type}${path}/${width}`;
    }
}
