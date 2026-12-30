import { Inject, Injectable } from "@nestjs/common";
import { Config } from "@src/config/config";
import { CONFIG } from "@src/config/config.module";

import type { operations } from "./media-service.generated";

const TIMEOUT_MS = 5000;

type StatusResponse = operations["getStatus"]["responses"]["200"]["content"]["application/json"];

@Injectable()
export class MediaServiceClient {
    constructor(@Inject(CONFIG) private readonly config: Config) {}

    getStatus(): Promise<StatusResponse> {
        return this.get<StatusResponse>("/internal/status");
    }

    private async get<Response>(path: string): Promise<Response> {
        const { url, token } = this.config.mediaService;
        const response = await fetch(new URL(path, url), {
            headers: { authorization: `Bearer ${token}` },
            signal: AbortSignal.timeout(TIMEOUT_MS),
        });
        if (!response.ok) {
            throw new Error(`Media service responded with ${response.status} for ${path}`);
        }
        return (await response.json()) as Response;
    }
}
