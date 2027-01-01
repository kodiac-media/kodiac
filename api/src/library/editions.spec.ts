import { describe, expect, it } from "vitest";

import { groupByEdition } from "./editions";
import { MediaFileProblem } from "./entities/library.enums";
import type { MediaFile } from "./entities/media-file.entity";

const createFile = (edition: string | null, width: number, problem?: MediaFileProblem) => ({
    edition,
    problem,
    videoStreams: [{ width, height: 1000 }] as MediaFile["videoStreams"],
});

describe("groupByEdition", () => {
    it("starts with the normal edition and the best file", () => {
        const [extended, small, large] = [createFile("Extended Edition", 1920), createFile(null, 1280), createFile(null, 3840)];
        expect(groupByEdition([extended, small, large])).toEqual([
            { name: "", files: [large, small] },
            { name: "Extended Edition", files: [extended] },
        ]);
    });

    it("ignores files that cannot be played", () => {
        expect(groupByEdition([createFile("Uncut", 1920, MediaFileProblem.unreadable)])).toEqual([]);
    });
});
