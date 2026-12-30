import { MikroOrmModule } from "@dextinity/cms-api";
import { Module } from "@nestjs/common";

import { MigrateCommand } from "./migrate.command";
import { ormConfig } from "./ormconfig";

@Module({
    imports: [MikroOrmModule.forRoot({ ormConfig })],
    providers: [MigrateCommand],
})
export class DbModule {}
