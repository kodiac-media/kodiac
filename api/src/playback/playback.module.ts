import { MikroOrmModule } from "@mikro-orm/nestjs";
import { Module } from "@nestjs/common";
import { MediaModule } from "@src/media/media.module";
import { SettingsModule } from "@src/settings/settings.module";

import { PlaybackState } from "./entities/playback-state.entity";
import { PlaybackResolver } from "./playback.resolver";
import { PlaybackService } from "./playback.service";
import { PlaybackStateService } from "./playback-state.service";
import { PlaybackTokenService } from "./playback-token.service";
import { TranscodingSettingsResolver } from "./transcoding-settings.resolver";

@Module({
    imports: [MikroOrmModule.forFeature([PlaybackState]), MediaModule, SettingsModule],
    providers: [PlaybackResolver, PlaybackService, PlaybackStateService, PlaybackTokenService, TranscodingSettingsResolver],
})
export class PlaybackModule {}
