const MAX_FAILURES = 10;
const WINDOW_MS = 15 * 60 * 1000;

/**
 * Limits how often a password can be tried. Counts for all clients together, because there is only one account and the address of a client
 * behind a reverse proxy cannot be trusted. Devices that are signed in already are not affected.
 */
export class LoginAttempts {
    private attempts: number[] = [];

    /** Counts the attempt before the password is checked, so that requests at the same time cannot get around the limit. */
    start(now = Date.now()): boolean {
        this.attempts = this.attempts.filter((time) => time > now - WINDOW_MS);
        if (this.attempts.length >= MAX_FAILURES) {
            return false;
        }
        this.attempts.push(now);
        return true;
    }

    reset(): void {
        this.attempts = [];
    }
}
