import { MikroOrmModule } from "@mikro-orm/nestjs";
import { Module } from "@nestjs/common";

import { Header } from "./entities/header.entity";
import { HeaderResolver } from "./header.resolver";

@Module({
    imports: [MikroOrmModule.forFeature([Header])],
    providers: [HeaderResolver],
})
export class HeadersModule {}
