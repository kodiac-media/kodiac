const SAMPLE_WIDTH_PX = 96;

/** `white` and `black`: Has no color. `partlyWhite`: Has white words next to colored ones. `readable`: Can be seen on every background as it is. */
export type LogoKind = "white" | "black" | "partlyWhite" | "readable";

/** Expects RGBA values. */
export function getKindOfPixels(pixels: ArrayLike<number>): LogoKind {
    let bright = 0;
    let dark = 0;
    let colored = 0;
    let total = 0;
    for (let i = 0; i < pixels.length; i += 4) {
        const max = Math.max(pixels[i], pixels[i + 1], pixels[i + 2]);
        const min = Math.min(pixels[i], pixels[i + 1], pixels[i + 2]);
        const opacity = pixels[i + 3];
        total += opacity;
        if (max - min > 50) {
            colored += opacity;
        } else if (min > 150) {
            bright += opacity;
        } else if (max < 90) {
            dark += opacity;
        }
    }
    if (colored < total * 0.05) {
        if (bright > dark) {
            return "white";
        }
        // With more white, the dark area usually lies behind white text and already makes it readable
        return dark > total * 0.5 && bright < total * 0.1 ? "black" : "readable";
    }
    // Less white is usually only an outline. With dark parts, the white is usually on top of them.
    return bright > total * 0.15 && dark < total * 0.1 ? "partlyWhite" : "readable";
}

export function getLogoKind(image: HTMLImageElement): LogoKind {
    const canvas = document.createElement("canvas");
    canvas.width = SAMPLE_WIDTH_PX;
    canvas.height = Math.max(1, Math.round((SAMPLE_WIDTH_PX * image.naturalHeight) / image.naturalWidth));
    const context = canvas.getContext("2d");
    if (!context || image.naturalWidth === 0) {
        return "readable";
    }
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return getKindOfPixels(context.getImageData(0, 0, canvas.width, canvas.height).data);
}
