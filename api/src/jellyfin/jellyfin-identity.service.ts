import { Inject, Injectable } from "@nestjs/common";
import { Config } from "@src/config/config";
import { CONFIG } from "@src/config/config.module";
import { createHash, createHmac, timingSafeEqual } from "crypto";

import { createInstallationId, toJellyfinId } from "./ids";

const SIGNATURE_LENGTH = 32;
const VERSION_LENGTH = 8;

/** IDs of the server and its only user, and the tags of images. */
@Injectable()
export class JellyfinIdentityService {
    readonly serverId: string;
    readonly userId: string;
    private readonly imageKey: string;

    constructor(@Inject(CONFIG) config: Config) {
        this.serverId = createInstallationId(config, "server");
        this.userId = createInstallationId(config, "user");
        this.imageKey = `${config.mediaService.token}:jellyfin-image`;
    }

    /**
     * Apps load images without their token, but with this tag. Only signed-in apps receive it, so nobody else can load the images.
     * The first part changes with the image, because apps keep images for a long time.
     */
    createImageTag(itemId: string, path: string): string {
        return createHash("sha256").update(path).digest("hex").slice(0, VERSION_LENGTH) + this.signImage(itemId);
    }

    isImageTagValid(itemId: string, tag: string): boolean {
        const actual = Buffer.from(tag.slice(VERSION_LENGTH));
        const expected = Buffer.from(this.signImage(itemId));
        return actual.length === expected.length && timingSafeEqual(actual, expected);
    }

    private signImage(itemId: string): string {
        return createHmac("sha256", this.imageKey).update(toJellyfinId(itemId)).digest("hex").slice(0, SIGNATURE_LENGTH);
    }
}
