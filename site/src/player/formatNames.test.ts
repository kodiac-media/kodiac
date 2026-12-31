import { getChannelName, getCodecName, getLanguageName } from "@src/player/formatNames";
import { expect, it } from "vitest";

it("uses the names that people know from their devices", () => {
    expect([getCodecName("eac3"), getCodecName("opus")]).toEqual(["Dolby Digital Plus", "OPUS"]);
    expect([getChannelName(6), getChannelName(4)]).toEqual(["5.1", "4"]);
});

it.each([
    ["ger", "de", "Deutsch"],
    ["jpn", "en", "Japanese"],
    ["und", "en", null],
    ["not a language", "en", null],
    [null, "en", null],
])("names the language %s in %s", (language, locale, expected) => {
    expect(getLanguageName(language, locale)).toBe(expected);
});
