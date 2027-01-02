const SAMPLE_WIDTH_PX = 96;

/** Whether the visible pixels are mostly so bright that they are hard to see on a light background. Expects RGBA values. */
export function isMostlyBright(pixels: ArrayLike<number>): boolean {
    let bright = 0;
    let dark = 0;
    let total = 0;
    for (let i = 0; i < pixels.length; i += 4) {
        const brightness = (0.2126 * pixels[i] + 0.7152 * pixels[i + 1] + 0.0722 * pixels[i + 2]) / 255;
        const opacity = pixels[i + 3];
        total += opacity;
        if (brightness > 0.65) {
            bright += opacity;
        } else if (Math.max(pixels[i], pixels[i + 1], pixels[i + 2]) < 90) {
            // Not by brightness, because a strong red is rather dark, but usually a word and not the area behind one
            dark += opacity;
        }
    }
    // A dark area usually lies behind the bright text, which makes it readable. A small bright part can still be a whole word.
    return bright > dark && bright > total * 0.15;
}

export function isBrightLogo(image: HTMLImageElement): boolean {
    const canvas = document.createElement("canvas");
    canvas.width = SAMPLE_WIDTH_PX;
    canvas.height = Math.max(1, Math.round((SAMPLE_WIDTH_PX * image.naturalHeight) / image.naturalWidth));
    const context = canvas.getContext("2d");
    if (!context || image.naturalWidth === 0) {
        return false;
    }
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return isMostlyBright(context.getImageData(0, 0, canvas.width, canvas.height).data);
}
