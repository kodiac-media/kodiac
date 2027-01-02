import { EntityManager } from "@mikro-orm/postgresql";
import { Injectable } from "@nestjs/common";
import { SettingsService } from "@src/settings/settings.service";
import { createHash, randomBytes } from "crypto";

import type { ClientInfo } from "./credentials";
import { JellyfinSession } from "./entities/jellyfin-session.entity";
import { LoginAttempts } from "./login-attempts";
import { hashPassword, isPasswordCorrect } from "./password";

const TOKEN_LENGTH = 32;
const MAX_TEXT_LENGTH = 200;
const HOUR_MS = 60 * 60 * 1000;
/** Devices that are not used for this long have to sign in again. */
const SESSION_LIFETIME_MS = 90 * 24 * HOUR_MS;

export enum LoginError {
    wrongCredentials = "wrongCredentials",
    tooManyAttempts = "tooManyAttempts",
}

interface Credentials {
    username: string;
    password: string;
}

/** Jellyfin apps don't support the login of Kodiac, so they have an account of their own. */
@Injectable()
export class JellyfinAuthService {
    private readonly loginAttempts = new LoginAttempts();
    /** Takes as long as the real one, so that the duration does not show whether the username is right. */
    private readonly unknownPasswordHash = hashPassword(randomBytes(TOKEN_LENGTH).toString("hex"));

    constructor(
        private readonly entityManager: EntityManager,
        private readonly settingsService: SettingsService,
    ) {}

    async isEnabled(): Promise<boolean> {
        return (await this.settingsService.get()).isJellyfinEnabled;
    }

    /** Returns the token, which is not stored. */
    async signIn({ username, password }: Credentials, { client, device, deviceId }: ClientInfo): Promise<{ token: string } | { error: LoginError }> {
        if (!this.loginAttempts.start()) {
            return { error: LoginError.tooManyAttempts };
        }
        const { jellyfinUsername, jellyfinPasswordHash } = await this.settingsService.get();
        const isUsernameCorrect = jellyfinUsername?.toLowerCase() === username.trim().toLowerCase();
        const hash = (isUsernameCorrect && jellyfinPasswordHash) || (await this.unknownPasswordHash);
        if (!(await isPasswordCorrect(password, hash))) {
            return { error: LoginError.wrongCredentials };
        }
        this.loginAttempts.reset();

        const token = randomBytes(TOKEN_LENGTH).toString("hex");
        const session = {
            tokenHash: hashToken(token),
            deviceId: shorten(deviceId),
            deviceName: shorten(device),
            client: shorten(client),
        };
        await this.entityManager.transactional(async (em) => {
            await em.nativeDelete(JellyfinSession, {
                $or: [
                    { lastUsedAt: { $lt: new Date(Date.now() - SESSION_LIFETIME_MS) } },
                    // The device replaces its token
                    ...(session.deviceId ? [{ deviceId: session.deviceId, client: session.client }] : []),
                ],
            });
            em.create(JellyfinSession, session);
        });
        return { token };
    }

    async findSession(token: string): Promise<JellyfinSession | null> {
        const session = await this.entityManager.findOne(JellyfinSession, {
            tokenHash: hashToken(token),
            lastUsedAt: { $gte: new Date(Date.now() - SESSION_LIFETIME_MS) },
        });
        if (session && session.lastUsedAt.getTime() < Date.now() - HOUR_MS) {
            await this.entityManager.nativeUpdate(JellyfinSession, session.id, { lastUsedAt: new Date() });
        }
        return session;
    }

    async signOut(session: JellyfinSession): Promise<void> {
        await this.entityManager.nativeDelete(JellyfinSession, session.id);
    }

    async signOutAll(): Promise<void> {
        await this.entityManager.nativeDelete(JellyfinSession, {});
    }

    async countSessions(): Promise<number> {
        return this.entityManager.count(JellyfinSession, { lastUsedAt: { $gte: new Date(Date.now() - SESSION_LIFETIME_MS) } });
    }
}

/** Without a salt, because tokens are random and long enough. */
function hashToken(token: string): string {
    return createHash("sha256").update(token).digest("hex");
}

function shorten(text: string | undefined): string {
    return text?.slice(0, MAX_TEXT_LENGTH) ?? "";
}
