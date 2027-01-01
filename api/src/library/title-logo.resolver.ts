import { RequiredPermission } from "@dextinity/cms-api";
import { Inject } from "@nestjs/common";
import { Args, Int, Parent, ResolveField, Resolver } from "@nestjs/graphql";
import type { Config } from "@src/config/config";
import { CONFIG } from "@src/config/config.module";

import { TitleLogo } from "./dto/title-logo.object";
import { getImageUrl } from "./get-image-url";

@Resolver(() => TitleLogo)
@RequiredPermission(["library"], { skipScopeCheck: true })
export class TitleLogoResolver {
    constructor(@Inject(CONFIG) private readonly config: Config) {}

    @ResolveField(() => String)
    url(@Parent() { titleId, language, path }: TitleLogo, @Args("width", { type: () => Int }) width: number): string | null {
        return getImageUrl(this.config, `${titleId}/logo/${language}`, path, width);
    }
}
