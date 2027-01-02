import { Module } from "@nestjs/common";
import { LibraryModule } from "@src/library/library.module";
import { SettingsModule } from "@src/settings/settings.module";

import { TitleRowsResolver } from "./title-rows.resolver";
import { TitleRowsService } from "./title-rows.service";

/** Suggests what to watch. */
@Module({ imports: [LibraryModule, SettingsModule], providers: [TitleRowsResolver, TitleRowsService] })
export class TitleRowsModule {}
