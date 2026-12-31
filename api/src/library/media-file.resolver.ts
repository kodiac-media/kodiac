import { RequiredPermission } from "@dextinity/cms-api";
import { Parent, ResolveField, Resolver } from "@nestjs/graphql";

import { VideoQuality } from "./dto/title-file-summary.object";
import { MediaFile } from "./entities/media-file.entity";
import { getVideoQuality } from "./video-quality";

@Resolver(() => MediaFile)
@RequiredPermission(["library"], { skipScopeCheck: true })
export class MediaFileResolver {
    @ResolveField(() => VideoQuality, { nullable: true })
    quality(@Parent() { videoStreams: [video] }: MediaFile): VideoQuality | null {
        return video ? getVideoQuality(video) : null;
    }
}
