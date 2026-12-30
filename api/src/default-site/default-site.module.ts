import { Module } from "@nestjs/common";

import { DefaultSiteCommand } from "./default-site.command";
import { DefaultSiteService } from "./default-site.service";

@Module({ providers: [DefaultSiteService, DefaultSiteCommand] })
export class DefaultSiteModule {}
