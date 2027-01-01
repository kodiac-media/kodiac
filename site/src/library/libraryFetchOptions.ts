/** Libraries change with every scan, so their data is cached only for a short time. */
export const libraryFetchOptions = { next: { revalidate: 60 } };
