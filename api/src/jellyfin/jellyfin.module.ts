import { MikroOrmModule } from "@mikro-orm/nestjs";
import { Module } from "@nestjs/common";
import { SettingsModule } from "@src/settings/settings.module";

import { JellyfinSession } from "./entities/jellyfin-session.entity";
import { JellyfinAuthService } from "./jellyfin-auth.service";
import { JellyfinIdentityService } from "./jellyfin-identity.service";
import { JellyfinSettingsResolver } from "./jellyfin-settings.resolver";
import { JellyfinSystemController } from "./jellyfin-system.controller";

/** Lets Jellyfin apps use Kodiac. Translates their requests, everything else is done by the services of the other modules. */
@Module({
    imports: [MikroOrmModule.forFeature([JellyfinSession]), SettingsModule],
    controllers: [JellyfinSystemController],
    providers: [JellyfinAuthService, JellyfinIdentityService, JellyfinSettingsResolver],
})
export class JellyfinModule {}
