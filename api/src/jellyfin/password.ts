import { randomBytes, scrypt, type ScryptOptions, timingSafeEqual } from "crypto";

// Recommended by OWASP for scrypt. The hash contains them, so they can be raised later.
const COST = 2 ** 16;
const BLOCK_SIZE = 8;
const PARALLELIZATION = 2;
const KEY_LENGTH = 32;
const SALT_LENGTH = 16;

export async function hashPassword(password: string): Promise<string> {
    const salt = randomBytes(SALT_LENGTH);
    const key = await deriveKey(password, salt, { cost: COST, blockSize: BLOCK_SIZE, parallelization: PARALLELIZATION });
    return ["scrypt", COST, BLOCK_SIZE, PARALLELIZATION, salt.toString("base64url"), key.toString("base64url")].join("$");
}

export async function isPasswordCorrect(password: string, hash: string): Promise<boolean> {
    const [algorithm, cost, blockSize, parallelization, salt, key] = hash.split("$");
    if (algorithm !== "scrypt" || !salt || !key) {
        return false;
    }
    const expected = Buffer.from(key, "base64url");
    const actual = await deriveKey(password, Buffer.from(salt, "base64url"), {
        cost: Number(cost),
        blockSize: Number(blockSize),
        parallelization: Number(parallelization),
    });
    return expected.length === actual.length && timingSafeEqual(expected, actual);
}

function deriveKey(
    password: string,
    salt: Buffer,
    options: Required<Pick<ScryptOptions, "cost" | "blockSize" | "parallelization">>,
): Promise<Buffer> {
    // Node allows too little memory by default for this cost
    const maxmem = 256 * options.cost * options.blockSize;
    return new Promise((resolve, reject) => {
        // Different keyboards write the same character in different ways
        scrypt(password.normalize("NFKC"), salt, KEY_LENGTH, { ...options, maxmem }, (error, key) => (error ? reject(error) : resolve(key)));
    });
}
