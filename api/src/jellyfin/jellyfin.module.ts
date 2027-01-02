import { MikroOrmModule } from "@mikro-orm/nestjs";
import { Module } from "@nestjs/common";
import { SettingsModule } from "@src/settings/settings.module";

import { JellyfinSession } from "./entities/jellyfin-session.entity";
import { JellyfinAuthService } from "./jellyfin-auth.service";
import { JellyfinSettingsResolver } from "./jellyfin-settings.resolver";

/** Lets Jellyfin apps use Kodiac. Translates their requests, everything else is done by the services of the other modules. */
@Module({
    imports: [MikroOrmModule.forFeature([JellyfinSession]), SettingsModule],
    providers: [JellyfinAuthService, JellyfinSettingsResolver],
})
export class JellyfinModule {}
