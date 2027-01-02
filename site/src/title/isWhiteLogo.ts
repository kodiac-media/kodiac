const SAMPLE_WIDTH_PX = 96;

/** Whether the visible pixels are mostly white or light gray, and hardly any have a color. Expects RGBA values. */
export function isMostlyWhite(pixels: ArrayLike<number>): boolean {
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
    // A larger dark area usually lies behind the white text and already makes it readable
    return bright > dark && colored < total * 0.05;
}

export function isWhiteLogo(image: HTMLImageElement): boolean {
    const canvas = document.createElement("canvas");
    canvas.width = SAMPLE_WIDTH_PX;
    canvas.height = Math.max(1, Math.round((SAMPLE_WIDTH_PX * image.naturalHeight) / image.naturalWidth));
    const context = canvas.getContext("2d");
    if (!context || image.naturalWidth === 0) {
        return false;
    }
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return isMostlyWhite(context.getImageData(0, 0, canvas.width, canvas.height).data);
}
