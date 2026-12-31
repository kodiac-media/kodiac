import { RequiredPermission } from "@dextinity/cms-api";
import { Inject } from "@nestjs/common";
import { Args, Int, Parent, ResolveField, Resolver } from "@nestjs/graphql";
import type { Config } from "@src/config/config";
import { CONFIG } from "@src/config/config.module";

import { MetadataCandidate } from "./dto/metadata-candidate.object";

@Resolver(() => MetadataCandidate)
@RequiredPermission(["library"], { skipScopeCheck: true })
export class MetadataCandidateResolver {
    constructor(@Inject(CONFIG) private readonly config: Config) {}

    @ResolveField(() => String, { nullable: true })
    posterUrl(@Parent() { posterPath }: MetadataCandidate, @Args("width", { type: () => Int }) width: number): string | null {
        return posterPath ? `${this.config.apiUrl}/title-images/candidates/poster${posterPath}/${width}` : null;
    }
}
