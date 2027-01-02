import { formatFileSize } from "@src/util/formatFileSize";
import { createIntl } from "react-intl";
import { describe, expect, it } from "vitest";

const en = createIntl({ locale: "en" });
const de = createIntl({ locale: "de" });

describe("formatFileSize", () => {
    it.each([
        [0, "0 byte"],
        [1024 ** 2 * 350, "350 MB"],
        [1024 ** 3 * 4.25, "4.3 GB"],
        [1024 ** 3 * 148.4, "148 GB"],
        [1024 ** 3 - 1, "1 GB"],
        [1024 ** 4 * 1.5, "1.5 TB"],
    ])("formats %d bytes as %s", (bytes, expected) => {
        expect(formatFileSize(en, bytes)).toBe(expected);
    });

    it("uses the format of the language", () => {
        expect(formatFileSize(de, 1024 ** 3 * 4.25)).toBe("4,3\u00a0GB");
    });
});
