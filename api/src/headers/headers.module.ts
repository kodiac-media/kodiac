import { MikroOrmModule } from "@mikro-orm/nestjs";
import { Module } from "@nestjs/common";
import { LibraryModule } from "@src/library/library.module";

import { Header } from "./entities/header.entity";
import { HeaderResolver } from "./header.resolver";
import { SiteImagesController } from "./site-images.controller";

@Module({
    imports: [LibraryModule, MikroOrmModule.forFeature([Header])],
    controllers: [SiteImagesController],
    providers: [HeaderResolver],
})
export class HeadersModule {}
