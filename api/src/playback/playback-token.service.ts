import { Inject, Injectable } from "@nestjs/common";
import { Config } from "@src/config/config";
import { CONFIG } from "@src/config/config.module";
import type { components } from "@src/media/media-service.generated";
import { createCipheriv, createDecipheriv, createHmac, randomBytes } from "crypto";

type PlaybackClaims = components["schemas"]["PlaybackClaims"];

/** The media service ignores the additional fields. */
export interface PlaybackTokenContent extends PlaybackClaims {
    viewerId: string;
    fileId: string;
}

const ALGORITHM = "aes-256-gcm";
const KEY_LABEL = "kodiac-playback-token";
const VERSION = Buffer.from([1]);
const NONCE_LENGTH = 12;
const TAG_LENGTH = 16;

/** Tokens are encrypted, because they contain the path of the file. The media service opens them in `token.rs`. */
@Injectable()
export class PlaybackTokenService {
    private readonly key: Buffer;

    constructor(@Inject(CONFIG) config: Config) {
        this.key = createHmac("sha256", config.mediaService.token).update(KEY_LABEL).digest();
    }

    seal(content: PlaybackTokenContent): string {
        const nonce = randomBytes(NONCE_LENGTH);
        const cipher = createCipheriv(ALGORITHM, this.key, nonce, { authTagLength: TAG_LENGTH }).setAAD(VERSION);
        const encrypted = Buffer.concat([cipher.update(JSON.stringify(content), "utf8"), cipher.final()]);
        return Buffer.concat([VERSION, nonce, encrypted, cipher.getAuthTag()]).toString("base64url");
    }

    /** Returns `null` if this API did not create the token. Does not check whether it has expired. */
    open(token: string): PlaybackTokenContent | null {
        const data = Buffer.from(token, "base64url");
        const encryptedStart = VERSION.length + NONCE_LENGTH;
        if (data.length < encryptedStart + TAG_LENGTH || !data.subarray(0, VERSION.length).equals(VERSION)) {
            return null;
        }
        try {
            const decipher = createDecipheriv(ALGORITHM, this.key, data.subarray(VERSION.length, encryptedStart), { authTagLength: TAG_LENGTH })
                .setAAD(VERSION)
                .setAuthTag(data.subarray(-TAG_LENGTH));
            const content = Buffer.concat([decipher.update(data.subarray(encryptedStart, -TAG_LENGTH)), decipher.final()]);
            return JSON.parse(content.toString("utf8")) as PlaybackTokenContent;
        } catch {
            return null;
        }
    }
}
