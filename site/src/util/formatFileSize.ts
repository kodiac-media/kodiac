import type { IntlShape } from "react-intl";

const units = ["byte", "kilobyte", "megabyte", "gigabyte", "terabyte", "petabyte"];

/** Uses steps of 1024 like the admin, so that both show the same size. */
export function formatFileSize({ formatNumber }: Pick<IntlShape, "formatNumber">, bytes: number): string {
    let value = bytes;
    let unit = 0;
    // Rounded, so that it never shows 1,024 of a unit
    while (Math.round(value) >= 1024 && unit < units.length - 1) {
        value /= 1024;
        unit++;
    }
    return formatNumber(value, { style: "unit", unit: units[unit], maximumFractionDigits: value < 100 ? 1 : 0 });
}
