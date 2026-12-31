import { notFound } from "next/navigation";

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

/** Libraries change with every scan, so their pages are cached only for a short time. */
export const libraryFetchOptions = { next: { revalidate: 60 } };

/** Shows the page for missing content if the ID in the URL is not valid. */
export function validateId(id: string): void {
    if (!UUID.test(id)) {
        notFound();
    }
}
