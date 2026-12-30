import { CreateRequestContext, MikroORM } from "@mikro-orm/core";
import { Command, CommandRunner } from "nest-commander";

import { DefaultSiteService } from "./default-site.service";

@Command({ name: "create-default-site", description: "Creates the default pages for every site that has no pages yet" })
export class DefaultSiteCommand extends CommandRunner {
    constructor(
        private readonly defaultSiteService: DefaultSiteService,
        private readonly orm: MikroORM, // needed by @CreateRequestContext()
    ) {
        super();
    }

    @CreateRequestContext()
    async run(): Promise<void> {
        await this.defaultSiteService.createMissing();
    }
}
