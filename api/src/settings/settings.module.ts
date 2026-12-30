import { MikroOrmModule } from "@mikro-orm/nestjs";
import { Module } from "@nestjs/common";

import { Settings } from "./entities/settings.entity";
import { SettingsService } from "./settings.service";

@Module({
    imports: [MikroOrmModule.forFeature([Settings])],
    providers: [SettingsService],
    exports: [SettingsService],
})
export class SettingsModule {}
