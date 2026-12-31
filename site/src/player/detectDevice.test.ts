import { detectDevice } from "@src/player/detectDevice";
import { afterEach, describe, expect, it, vi } from "vitest";

function mockBrowser({ canPlayType, isTypeSupported }: { canPlayType: (type: string) => boolean; isTypeSupported?: (type: string) => boolean }) {
    vi.stubGlobal("document", { createElement: () => ({ canPlayType: (type: string) => (canPlayType(type) ? "probably" : "") }) });
    vi.stubGlobal("window", isTypeSupported ? { MediaSource: { isTypeSupported } } : {});
}

const isH264UpToLevel51 = (type: string) => /avc1\.(42E0|4D40|6400)(2A|33)/.test(type);

describe("detectDevice", () => {
    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it("reports codecs per container with the highest supported resolution", () => {
        mockBrowser({ canPlayType: (type) => type.startsWith("video/mp4") && (isH264UpToLevel51(type) || type.includes("mp4a.40.2")) });

        const { capabilities } = detectDevice();

        expect(capabilities.files).toHaveLength(1);
        expect(capabilities.files[0]).toMatchObject({ container: "mp4", audio: [{ codec: "aac", maxChannels: 8 }] });
        expect(capabilities.files[0].video).toContainEqual({
            codec: "h264",
            profiles: ["High"],
            maxBitDepth: 8,
            maxWidth: 4096,
            maxHeight: 2304,
            dolbyVisionProfiles: [],
        });
        expect(capabilities.files[0].video.some(({ maxBitDepth }) => maxBitDepth === 10)).toBe(false);
        expect(capabilities.outputChannels).toBe(2);
    });

    it("prefers the HLS support of the browser", () => {
        mockBrowser({ canPlayType: (type) => type === "application/vnd.apple.mpegurl" || type.includes("hvc1"), isTypeSupported: () => false });

        const { hlsSupport, capabilities } = detectDevice();

        expect(hlsSupport).toBe("native");
        expect(capabilities.hls?.video.map(({ codec }) => codec)).toEqual(["hevc", "hevc"]);
    });

    it("asks Media Source Extensions if the browser cannot play HLS", () => {
        mockBrowser({ canPlayType: () => false, isTypeSupported: (type) => type.includes("ac-3") });

        const { hlsSupport, capabilities } = detectDevice();

        expect(hlsSupport).toBe("mediaSource");
        expect(capabilities.hls).toEqual({ video: [], audio: [{ codec: "ac3", maxChannels: 6 }] });
    });

    it("reports no HLS without any support", () => {
        mockBrowser({ canPlayType: () => false });

        expect(detectDevice()).toMatchObject({ hlsSupport: null, capabilities: { files: [], hls: null } });
    });
});
