import { MikroOrmModule } from "@mikro-orm/nestjs";
import { Module } from "@nestjs/common";

import { Footer } from "./entities/footer.entity";
import { FooterResolver } from "./footer.resolver";

@Module({
    imports: [MikroOrmModule.forFeature([Footer])],
    providers: [FooterResolver],
})
export class FootersModule {}
