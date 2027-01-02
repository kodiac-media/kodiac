import { MikroOrmModule } from "@mikro-orm/nestjs";
import { Module } from "@nestjs/common";
import { LibraryModule } from "@src/library/library.module";
import { SettingsModule } from "@src/settings/settings.module";

import { JellyfinSession } from "./entities/jellyfin-session.entity";
import { JellyfinAuthService } from "./jellyfin-auth.service";
import { JellyfinIdentityService } from "./jellyfin-identity.service";
import { JellyfinImagesController } from "./jellyfin-images.controller";
import { JellyfinItemMapper } from "./jellyfin-item.mapper";
import { JellyfinItemsController } from "./jellyfin-items.controller";
import { JellyfinItemsService } from "./jellyfin-items.service";
import { JellyfinSettingsResolver } from "./jellyfin-settings.resolver";
import { JellyfinSystemController } from "./jellyfin-system.controller";

/** Lets Jellyfin apps use Kodiac. Translates their requests, everything else is done by the services of the other modules. */
@Module({
    imports: [MikroOrmModule.forFeature([JellyfinSession]), LibraryModule, SettingsModule],
    controllers: [JellyfinImagesController, JellyfinItemsController, JellyfinSystemController],
    providers: [JellyfinAuthService, JellyfinIdentityService, JellyfinItemMapper, JellyfinItemsService, JellyfinSettingsResolver],
})
export class JellyfinModule {}
