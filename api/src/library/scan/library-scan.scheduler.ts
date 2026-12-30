import { Inject, Injectable, Logger, OnApplicationShutdown } from "@nestjs/common";
import { Config } from "@src/config/config";
import { CONFIG } from "@src/config/config.module";

import { LibraryScanService } from "./library-scan.service";

@Injectable()
export class LibraryScanScheduler implements OnApplicationShutdown {
    private readonly logger = new Logger(LibraryScanScheduler.name);
    private timer?: NodeJS.Timeout;

    constructor(
        @Inject(CONFIG) private readonly config: Config,
        private readonly libraryScanService: LibraryScanService,
    ) {}

    /** Only for the server. Console commands use the same modules, but must not start scans. */
    async start(): Promise<void> {
        await this.libraryScanService.markInterruptedScans();

        const { scanIntervalMinutes } = this.config.library;
        if (scanIntervalMinutes > 0) {
            this.timer = setInterval(() => {
                this.libraryScanService.startAll().catch((error) => this.logger.error("Cannot start the scans", error));
            }, scanIntervalMinutes * 60_000);
        }
    }

    onApplicationShutdown(): void {
        clearInterval(this.timer);
    }
}
