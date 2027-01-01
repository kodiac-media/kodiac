#!/usr/bin/env node
// Uploads images for the description of a pull request to the branch `assets` and prints their URLs.

import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, extname, join } from "node:path";

const REPOSITORY = "kodiac-media/kodiac";
const BRANCH = "assets";
const EXTENSIONS = [".png", ".jpg", ".jpeg", ".gif", ".webp"];
const MAX_MEGABYTES = 10;
const MAX_ATTEMPTS = 5;

function fail(message: string): never {
    console.error(`Error: ${message}`);
    process.exit(1);
}

function git(args: string[], env: NodeJS.ProcessEnv = {}): string {
    return execFileSync("git", args, { encoding: "utf8", env: { ...process.env, ...env } }).trim();
}

const [name, ...files] = process.argv.slice(2);

if (!name || files.length === 0) {
    fail("Usage: npm run pr-images -- <name> <file> [<file> …]");
}
if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(name)) {
    fail(`"${name}" must be in kebab-case, such as "2027-01-02-scan-progress"`);
}

const images = files.map((file) => {
    if (!existsSync(file)) fail(`${file} does not exist`);
    if (!EXTENSIONS.includes(extname(file).toLowerCase())) fail(`${file} must be one of: ${EXTENSIONS.join(", ")}`);
    if (statSync(file).size === 0) fail(`${file} is empty`);
    if (statSync(file).size > MAX_MEGABYTES * 1024 * 1024) fail(`${file} is larger than ${MAX_MEGABYTES} MB`);

    const fileName = basename(file)
        .toLowerCase()
        .replace(/[^a-z0-9.]+/g, "-");
    return { file, path: `pull-requests/${name}/${fileName}` };
});

if (new Set(images.map(({ path }) => path)).size !== images.length) {
    fail("Two files have the same name");
}

// Builds the commit without a checkout, so that the working tree, the index and the git hooks are not involved
function createCommit(parent: string): string {
    const directory = mkdtempSync(join(tmpdir(), "pr-images-"));
    const env = { GIT_INDEX_FILE: join(directory, "index") };
    try {
        git(["read-tree", parent], env);
        for (const { file, path } of images) {
            const blob = git(["hash-object", "-w", "--no-filters", "--", file]);
            git(["update-index", "--add", "--cacheinfo", `100644,${blob},${path}`], env);
        }
        const tree = git(["write-tree"], env);
        if (tree === git(["rev-parse", `${parent}^{tree}`])) return parent;
        return git(["commit-tree", tree, "-p", parent, "-m", `Add images for ${name}`]);
    } finally {
        rmSync(directory, { recursive: true, force: true });
    }
}

// The push fails if somebody else uploaded images in the meantime. The next attempt builds on their commit.
function upload(): string {
    for (let attempt = 1; ; attempt++) {
        git(["fetch", "--quiet", "origin", `refs/heads/${BRANCH}`]);
        const parent = git(["rev-parse", "FETCH_HEAD"]);
        const commit = createCommit(parent);
        if (commit === parent) return commit;
        try {
            git(["push", "--quiet", "--no-verify", "origin", `${commit}:refs/heads/${BRANCH}`]);
            return commit;
        } catch (error) {
            if (attempt === MAX_ATTEMPTS) throw error;
        }
    }
}

const commit = upload();

for (const { file, path } of images) {
    if (git(["rev-parse", `${commit}:${path}`]) !== git(["hash-object", "--no-filters", "--", file])) {
        fail(`${path} on the branch differs from ${file}`);
    }
    // The URL contains the commit, so that an image that is replaced later stays the same in older descriptions
    console.log(`https://github.com/${REPOSITORY}/blob/${commit}/${path}?raw=true`);
}
