import { Module } from "@nestjs/common";

import { MediaServiceClient } from "./media-service.client";
import { MediaServiceResolver } from "./media-service.resolver";

@Module({ providers: [MediaServiceClient, MediaServiceResolver], exports: [MediaServiceClient] })
export class MediaModule {}
