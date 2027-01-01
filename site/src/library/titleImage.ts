/** The URL of the API requires a login in the admin. The site passes images on, see `titleImagesRewrite.ts`. */
export function getTitleImagePath(url: string): string {
    return url.slice(url.indexOf("/title-images/"));
}

/** Creates the `srcset` of an image from its URLs by width. The API scales the images, so `next/image` is not needed. */
export function createSrcSet(urlsByWidth: Record<number, string>): string {
    return Object.entries(urlsByWidth)
        .map(([width, url]) => `${getTitleImagePath(url)} ${width}w`)
        .join(", ");
}
