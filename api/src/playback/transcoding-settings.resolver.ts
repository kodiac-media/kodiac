import { RequiredPermission } from "@dextinity/cms-api";
import { Logger } from "@nestjs/common";
import { Args, Mutation, Query, ResolveField, Resolver } from "@nestjs/graphql";
import { MediaServiceClient } from "@src/media/media-service.client";
import { TranscodingGpu } from "@src/media/media-service-status.object";
import { SettingsService } from "@src/settings/settings.service";

import { TranscodingSettingsInput } from "./dto/transcoding-settings.input";
import { TranscodingSettings } from "./dto/transcoding-settings.object";

@Resolver(() => TranscodingSettings)
@RequiredPermission(["settings"], { skipScopeCheck: true })
export class TranscodingSettingsResolver {
    private readonly logger = new Logger(TranscodingSettingsResolver.name);

    constructor(
        private readonly mediaServiceClient: MediaServiceClient,
        private readonly settingsService: SettingsService,
    ) {}

    @Query(() => TranscodingSettings)
    async transcodingSettings(): Promise<TranscodingSettings> {
        const settings = await this.settingsService.get();
        return {
            isVideoAllowed: settings.isVideoTranscodingAllowed,
            isAudioAllowed: settings.isAudioTranscodingAllowed,
            device: settings.transcodingDevice,
            quality: settings.transcodingQuality,
            maxHeight: settings.maxTranscodingHeight,
            maxVideos: settings.maxVideoTranscodings,
        };
    }

    @Mutation(() => TranscodingSettings)
    async updateTranscodingSettings(
        @Args("input", { type: () => TranscodingSettingsInput }) input: TranscodingSettingsInput,
    ): Promise<TranscodingSettings> {
        await this.settingsService.update({
            isVideoTranscodingAllowed: input.isVideoAllowed,
            isAudioTranscodingAllowed: input.isAudioAllowed,
            transcodingDevice: input.device ?? null,
            transcodingQuality: input.quality,
            maxTranscodingHeight: input.maxHeight,
            maxVideoTranscodings: input.maxVideos ?? null,
        });
        return this.transcodingSettings();
    }

    @ResolveField(() => [TranscodingGpu], { nullable: true, description: "Null if the media service cannot be reached" })
    async gpus(): Promise<TranscodingGpu[] | null> {
        try {
            return (await this.mediaServiceClient.getStatus()).gpus;
        } catch (error) {
            this.logger.error("Cannot load the GPUs of the media service", error);
            return null;
        }
    }
}
