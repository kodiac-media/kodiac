import { AffectedEntity, RequiredPermission } from "@dextinity/cms-api";
import { EntityManager } from "@mikro-orm/postgresql";
import { BadRequestException } from "@nestjs/common";
import { Args, ID, Int, Mutation, Parent, Query, ResolveField, Resolver } from "@nestjs/graphql";

import { MediaFileAssignmentInput } from "./dto/media-file-assignment.input";
import { MediaFileAssignment } from "./dto/media-file-assignment.object";
import { MediaFileEditionInput } from "./dto/media-file-edition.input";
import { VideoQuality } from "./dto/title-file-summary.object";
import { MediaFile } from "./entities/media-file.entity";
import { AudioStream, SubtitleStream } from "./entities/media-streams.object";
import { MediaFileAssignmentService } from "./media-file-assignment.service";
import { MediaFileEditionService } from "./media-file-edition.service";
import { getDefaultAudioIndex, getDefaultSubtitleIndex, isTrackHidden, setDefaultTrack, setTrackHidden } from "./media-file-tracks";
import { getVideoQuality } from "./video-quality";

@Resolver(() => MediaFile)
@RequiredPermission(["library"], { skipScopeCheck: true })
export class MediaFileResolver {
    constructor(
        private readonly entityManager: EntityManager,
        private readonly assignmentService: MediaFileAssignmentService,
        private readonly editionService: MediaFileEditionService,
    ) {}

    @Query(() => MediaFile)
    @AffectedEntity(MediaFile)
    async mediaFile(@Args("id", { type: () => ID }) id: string): Promise<MediaFile> {
        return this.entityManager.findOneOrFail(MediaFile, id);
    }

    @Mutation(() => Boolean, { description: "Assigns the file to a title of its library. Scans keep this. A title without other files is deleted." })
    @AffectedEntity(MediaFile)
    async assignMediaFile(
        @Args("id", { type: () => ID }) id: string,
        @Args("input", { type: () => MediaFileAssignmentInput }) input: MediaFileAssignmentInput,
    ): Promise<boolean> {
        await this.assignmentService.assign(id, input);
        return true;
    }

    @Mutation(() => Boolean, { description: "Starts a scan that assigns the file according to its path again" })
    @AffectedEntity(MediaFile)
    async resetMediaFileAssignment(@Args("id", { type: () => ID }) id: string): Promise<boolean> {
        await this.assignmentService.reset(id);
        return true;
    }

    @Mutation(() => MediaFile, { description: "Scans keep this" })
    @AffectedEntity(MediaFile)
    async updateMediaFileEdition(
        @Args("id", { type: () => ID }) id: string,
        @Args("input", { type: () => MediaFileEditionInput }) { edition }: MediaFileEditionInput,
    ): Promise<MediaFile> {
        return this.editionService.setEdition(id, edition);
    }

    @Mutation(() => MediaFile, { description: "Uses the edition from the path of the file again" })
    @AffectedEntity(MediaFile)
    async resetMediaFileEdition(@Args("id", { type: () => ID }) id: string): Promise<MediaFile> {
        return this.editionService.setEdition(id, null);
    }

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

    @ResolveField(() => ID)
    libraryId(@Parent() { library }: MediaFile): string {
        return library.id;
    }

    @ResolveField(() => MediaFileAssignment, {
        nullable: true,
        description: "Title and episodes of the file. A suggestion if the file has no title.",
    })
    async assignment(@Parent() file: MediaFile): Promise<MediaFileAssignment | null> {
        return this.assignmentService.getAssignment(file);
    }

    @ResolveField(() => Boolean)
    isEditionChangedManually(@Parent() { manualEdition }: MediaFile): boolean {
        return typeof manualEdition === "string";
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
