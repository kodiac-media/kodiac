import { MikroOrmModule } from "@mikro-orm/nestjs";
import { Module } from "@nestjs/common";

import { WatchlistEntry } from "./entities/watchlist-entry.entity";
import { WatchlistResolver } from "./watchlist.resolver";
import { WatchlistService } from "./watchlist.service";

@Module({ imports: [MikroOrmModule.forFeature([WatchlistEntry])], providers: [WatchlistResolver, WatchlistService] })
export class WatchlistModule {}
