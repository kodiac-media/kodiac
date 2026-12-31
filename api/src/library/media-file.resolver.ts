import { AffectedEntity, RequiredPermission } from "@dextinity/cms-api";
import { EntityManager } from "@mikro-orm/postgresql";
import { BadRequestException } from "@nestjs/common";
import { Args, ID, Int, Mutation, Parent, ResolveField, Resolver } from "@nestjs/graphql";

import { VideoQuality } from "./dto/title-file-summary.object";
import { MediaFile } from "./entities/media-file.entity";
import { AudioStream, SubtitleStream } from "./entities/media-streams.object";
import { getDefaultAudioIndex, getDefaultSubtitleIndex, isTrackHidden, setDefaultTrack, setTrackHidden } from "./media-file-tracks";
import { getVideoQuality } from "./video-quality";

@Resolver(() => MediaFile)
@RequiredPermission(["library"], { skipScopeCheck: true })
export class MediaFileResolver {
    constructor(private readonly entityManager: EntityManager) {}

    @Mutation(() => MediaFile, { description: "Plays or shows the audio or subtitle track by default. The file itself stays the same." })
    @AffectedEntity(MediaFile)
    async setDefaultTrack(@Args("fileId", { type: () => ID }) fileId: string, @Args("index", { type: () => Int }) index: number): Promise<MediaFile> {
        const file = await this.entityManager.findOneOrFail(MediaFile, fileId);
        if (!setDefaultTrack(file, index)) {
            throw new BadRequestException("The file has no such track");
        }
        await this.entityManager.flush();
        return file;
    }

    @Mutation(() => MediaFile, { description: "Shows no subtitles by default" })
    @AffectedEntity(MediaFile)
    async removeDefaultSubtitle(@Args("fileId", { type: () => ID }) fileId: string): Promise<MediaFile> {
        const file = await this.entityManager.findOneOrFail(MediaFile, fileId);
        file.trackSettings = { ...file.trackSettings, defaultSubtitle: null };
        await this.entityManager.flush();
        return file;
    }

    @Mutation(() => MediaFile, { description: "Hides the audio or subtitle track in clients. One audio track always stays." })
    @AffectedEntity(MediaFile)
    async setTrackHidden(
        @Args("fileId", { type: () => ID }) fileId: string,
        @Args("index", { type: () => Int }) index: number,
        @Args("isHidden") isHidden: boolean,
    ): Promise<MediaFile> {
        const file = await this.entityManager.findOneOrFail(MediaFile, fileId);
        if (!setTrackHidden(file, index, isHidden)) {
            throw new BadRequestException("The file has no such track, or it is the last audio track that is not hidden");
        }
        await this.entityManager.flush();
        return file;
    }

    @ResolveField(() => VideoQuality, { nullable: true })
    quality(@Parent() { videoStreams: [video] }: MediaFile): VideoQuality | null {
        return video ? getVideoQuality(video) : null;
    }

    @ResolveField(() => [AudioStream])
    audioStreams(@Parent() file: MediaFile): AudioStream[] {
        const defaultIndex = getDefaultAudioIndex(file);
        return file.audioStreams.map((stream) => ({
            ...stream,
            isDefault: stream.index === defaultIndex,
            isHidden: isTrackHidden(file, stream.index),
        }));
    }

    @ResolveField(() => [SubtitleStream])
    subtitleStreams(@Parent() file: MediaFile): SubtitleStream[] {
        const defaultIndex = getDefaultSubtitleIndex(file);
        return file.subtitleStreams.map((stream) => ({
            ...stream,
            isDefault: stream.index === defaultIndex,
            isHidden: isTrackHidden(file, stream.index),
        }));
    }
}
