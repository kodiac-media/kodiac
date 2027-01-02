import { RequiredPermission } from "@dextinity/cms-api";
import { Inject } from "@nestjs/common";
import { Args, Int, Parent, ResolveField, Resolver } from "@nestjs/graphql";
import type { Config } from "@src/config/config";
import { CONFIG } from "@src/config/config.module";

import { TitleThumbnail } from "./dto/title-thumbnail.object";
import { getImageUrl } from "./get-image-url";

@Resolver(() => TitleThumbnail)
@RequiredPermission(["library"], { skipScopeCheck: true })
export class TitleThumbnailResolver {
    constructor(@Inject(CONFIG) private readonly config: Config) {}

    @ResolveField(() => String)
    url(@Parent() { titleId, language, path }: TitleThumbnail, @Args("width", { type: () => Int }) width: number): string | null {
        return getImageUrl(this.config, `${titleId}/thumbnail/${language}`, path, width);
    }
}
