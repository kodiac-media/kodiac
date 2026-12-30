import { type EntityData, EntityManager } from "@mikro-orm/postgresql";
import { Injectable } from "@nestjs/common";

import { Settings, SETTINGS_ID } from "./entities/settings.entity";

@Injectable()
export class SettingsService {
    constructor(private readonly entityManager: EntityManager) {}

    async get(): Promise<Settings> {
        return (await this.entityManager.fork().findOne(Settings, SETTINGS_ID)) ?? new Settings();
    }

    async update(changes: Omit<EntityData<Settings>, "id">): Promise<void> {
        await this.entityManager.fork().upsert(Settings, { id: SETTINGS_ID, ...changes });
    }
}
