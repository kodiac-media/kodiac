import { MikroOrmModule } from "@mikro-orm/nestjs";
import { Module } from "@nestjs/common";

import { PlaybackState } from "./entities/playback-state.entity";
import { PlaybackResolver } from "./playback.resolver";
import { PlaybackService } from "./playback.service";
import { PlaybackStateService } from "./playback-state.service";
import { PlaybackTokenService } from "./playback-token.service";

@Module({
    imports: [MikroOrmModule.forFeature([PlaybackState])],
    providers: [PlaybackResolver, PlaybackService, PlaybackStateService, PlaybackTokenService],
    exports: [PlaybackService, PlaybackStateService, PlaybackTokenService],
})
export class PlaybackModule {}
