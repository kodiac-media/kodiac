import { getSiteConfig } from "@src/util/siteConfig";
import { notFound } from "next/navigation";

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

/** Shows the page for missing content if the language or the ID in the URL is not valid. */
export function validateLibraryPageParams({ language, id }: { language: string; id: string }): void {
    if (!getSiteConfig().languages.includes(language) || !UUID.test(id)) {
        notFound();
    }
}
