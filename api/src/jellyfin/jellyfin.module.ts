import { MikroOrmModule } from "@mikro-orm/nestjs";
import { Module } from "@nestjs/common";
import { LibraryModule } from "@src/library/library.module";
import { MediaModule } from "@src/media/media.module";
import { PlaybackModule } from "@src/playback/playback.module";
import { SettingsModule } from "@src/settings/settings.module";

import { JellyfinSession } from "./entities/jellyfin-session.entity";
import { JellyfinAuthService } from "./jellyfin-auth.service";
import { JellyfinIdentityService } from "./jellyfin-identity.service";
import { JellyfinImagesController } from "./jellyfin-images.controller";
import { JellyfinItemMapper } from "./jellyfin-item.mapper";
import { JellyfinItemsController } from "./jellyfin-items.controller";
import { JellyfinItemsService } from "./jellyfin-items.service";
import { JellyfinPlaybackController } from "./jellyfin-playback.controller";
import { JellyfinPlaybackService } from "./jellyfin-playback.service";
import { JellyfinSettingsResolver } from "./jellyfin-settings.resolver";
import { JellyfinSystemController } from "./jellyfin-system.controller";
import { JellyfinUserDataService } from "./jellyfin-user-data.service";
import { JellyfinWatchController } from "./jellyfin-watch.controller";
import { JellyfinWatchService } from "./jellyfin-watch.service";

/** Lets Jellyfin apps use Kodiac. Translates their requests, everything else is done by the services of the other modules. */
@Module({
    imports: [MikroOrmModule.forFeature([JellyfinSession]), LibraryModule, MediaModule, PlaybackModule, SettingsModule],
    // `UserItems/Resume` and others have to come before the routes with an ID
    controllers: [JellyfinImagesController, JellyfinPlaybackController, JellyfinWatchController, JellyfinItemsController, JellyfinSystemController],
    providers: [
        JellyfinAuthService,
        JellyfinIdentityService,
        JellyfinItemMapper,
        JellyfinItemsService,
        JellyfinPlaybackService,
        JellyfinSettingsResolver,
        JellyfinUserDataService,
        JellyfinWatchService,
    ],
})
export class JellyfinModule {}
