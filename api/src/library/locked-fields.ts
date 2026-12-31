export function lock<Field>(lockedFields: Field[], field: Field): Field[] {
    return [...new Set([...lockedFields, field])];
}

export function unlock<Field>(lockedFields: Field[], field: Field): Field[] {
    return lockedFields.filter((lockedField) => lockedField !== field);
}
