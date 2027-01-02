import { Inject, Injectable } from "@nestjs/common";
import { Config } from "@src/config/config";
import { CONFIG } from "@src/config/config.module";

import type { operations } from "./media-service.generated";

const TIMEOUT_MS = 5000;
// `fetch` stops waiting for a response after 5 minutes
const FILE_ACCESS_TIMEOUT_MS = 290_000;

type JsonResponse<Operation extends keyof operations> = operations[Operation]["responses"][200]["content"]["application/json"];
type ListFilesOptions = operations["listFiles"]["parameters"]["query"];
type AnalyzeFilesOptions = operations["analyzeFiles"]["requestBody"]["content"]["application/json"];

interface RequestOptions {
    body?: object;
    timeoutMs?: number;
    signal?: AbortSignal;
}

/** `status` is missing if the media service cannot be reached or does not know the endpoint. */
export class MediaServiceError extends Error {
    constructor(
        message: string,
        readonly status?: number,
        options?: ErrorOptions,
    ) {
        super(message, options);
    }
}

@Injectable()
export class MediaServiceClient {
    constructor(@Inject(CONFIG) private readonly config: Config) {}

    getStatus(): Promise<JsonResponse<"getStatus">> {
        return this.request("/internal/status");
    }

    listFolders(path: string): Promise<JsonResponse<"listFolders">> {
        return this.request(`/internal/folders?${new URLSearchParams({ path })}`);
    }

    listFiles(options: ListFilesOptions, signal?: AbortSignal): Promise<JsonResponse<"listFiles">> {
        return this.request(`/internal/files?${new URLSearchParams(options)}`, { timeoutMs: FILE_ACCESS_TIMEOUT_MS, signal });
    }

    analyzeFiles(options: AnalyzeFilesOptions, signal?: AbortSignal): Promise<JsonResponse<"analyzeFiles">> {
        return this.request("/internal/analyze", { body: options, timeoutMs: FILE_ACCESS_TIMEOUT_MS, signal });
    }

    /** Returns WebVTT. The token of the playback decides which file it is. */
    async getSubtitles(token: string, index: number, range: { from: number; to: number }, signal?: AbortSignal): Promise<string> {
        const query = new URLSearchParams({ from: String(range.from), to: String(range.to) });
        const response = await this.send(`/media/${token}/subtitles/${index}?${query}`, { timeoutMs: FILE_ACCESS_TIMEOUT_MS, signal });
        return response.text();
    }

    /** Ends a playback early, so that it does not use resources anymore. */
    async stopPlayback(token: string): Promise<void> {
        await this.send(`/media/${token}/stop`, { body: {} });
    }

    private async request<Response>(path: string, options?: RequestOptions): Promise<Response> {
        const response = await this.send(path, options);
        return (await response.json()) as Response;
    }

    private async send(path: string, { body, timeoutMs = TIMEOUT_MS, signal }: RequestOptions = {}): Promise<Response> {
        const { url, token } = this.config.mediaService;
        const headers = { authorization: `Bearer ${token}`, ...(body ? { "content-type": "application/json" } : {}) };

        const response = await fetch(new URL(path, url), {
            method: body ? "POST" : "GET",
            headers,
            body: body && JSON.stringify(body),
            signal: AbortSignal.any([AbortSignal.timeout(timeoutMs), ...(signal ? [signal] : [])]),
        }).catch((error: unknown) => {
            throw new MediaServiceError("Cannot reach the media service", undefined, { cause: error });
        });
        if (!response.ok) {
            // Only errors of an endpoint have a body, not those of an unknown route
            const isEndpointError = response.headers.get("content-type")?.startsWith("application/json");
            throw new MediaServiceError(`Media service responded with ${response.status} for ${path}`, isEndpointError ? response.status : undefined);
        }
        return response;
    }
}
