import { RequiredPermission } from "@dextinity/cms-api";
import { Args, Mutation, Query, Resolver } from "@nestjs/graphql";
import { SettingsService } from "@src/settings/settings.service";

import { GeneralSettingsInput } from "./dto/general-settings.input";
import { GeneralSettings } from "./dto/general-settings.object";
import { TaskService } from "./task.service";

@Resolver(() => GeneralSettings)
@RequiredPermission(["settings"], { skipScopeCheck: true })
export class GeneralSettingsResolver {
    constructor(
        private readonly settingsService: SettingsService,
        private readonly taskService: TaskService,
    ) {}

    @Query(() => GeneralSettings)
    async generalSettings(): Promise<GeneralSettings> {
        const { timeZone } = await this.settingsService.get();
        return { timeZone };
    }

    @Mutation(() => GeneralSettings)
    async updateGeneralSettings(@Args("input", { type: () => GeneralSettingsInput }) { timeZone }: GeneralSettingsInput): Promise<GeneralSettings> {
        await this.settingsService.update({ timeZone });
        await this.taskService.updateNextRuns();
        return this.generalSettings();
    }
}
