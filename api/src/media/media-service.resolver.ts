import { RequiredPermission } from "@dextinity/cms-api";
import { Logger } from "@nestjs/common";
import { Query, Resolver } from "@nestjs/graphql";

import { MediaServiceClient } from "./media-service.client";
import { MediaServiceStatus } from "./media-service-status.object";

@Resolver()
@RequiredPermission(["mediaService"], { skipScopeCheck: true })
export class MediaServiceResolver {
    private readonly logger = new Logger(MediaServiceResolver.name);

    constructor(private readonly mediaServiceClient: MediaServiceClient) {}

    @Query(() => MediaServiceStatus, { nullable: true, description: "Null if the media service cannot be reached" })
    async mediaServiceStatus(): Promise<MediaServiceStatus | null> {
        try {
            return await this.mediaServiceClient.getStatus();
        } catch (error) {
            this.logger.error("Cannot load the media service status", error);
            return null;
        }
    }
}
