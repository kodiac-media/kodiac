import { useEffect, useState } from "react";
import { useIntl } from "react-intl";

/** Loads a row in the browser, because pages are rendered in advance for all viewers. Returns `undefined` until then, and `null` if it fails. */
export function usePersonalRow<Row>(fetchRow: (language: string) => Promise<Row>): Row | null | undefined {
    const { locale } = useIntl();
    const [row, setRow] = useState<Row | null>();

    useEffect(() => {
        let isActive = true;
        fetchRow(locale)
            .catch((error: unknown) => {
                console.error(error);
                return null;
            })
            .then((newRow) => isActive && setRow(newRow));
        return () => {
            isActive = false;
        };
    }, [fetchRow, locale]);

    return row;
}
