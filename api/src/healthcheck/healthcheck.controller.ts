import { DisableDextinityGuards } from "@dextinity/cms-api";
import { EntityManager } from "@mikro-orm/postgresql";
import { Controller, Get, Header } from "@nestjs/common";

@Controller("healthcheck")
@DisableDextinityGuards()
export class HealthcheckController {
    constructor(private readonly entityManager: EntityManager) {}

    @Get("live")
    @Header("cache-control", "no-store")
    live(): string {
        return "OK";
    }

    @Get("ready")
    @Header("cache-control", "no-store")
    async ready(): Promise<string> {
        await this.entityManager.execute("SELECT 1+1");
        return "OK";
    }
}
