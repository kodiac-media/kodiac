import type { IntlShape } from "react-intl";

export function getSeasonName(intl: IntlShape, number: number): string {
    return number === 0
        ? intl.formatMessage({ id: "library.season.specials", defaultMessage: "Specials" })
        : intl.formatMessage({ id: "library.season.name", defaultMessage: "Season {number}" }, { number });
}
