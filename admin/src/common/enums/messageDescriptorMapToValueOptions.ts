import type { IntlShape, MessageDescriptor } from "react-intl";

export function messageDescriptorMapToValueOptions<T extends string>(
    map: Record<T, MessageDescriptor>,
    intl: IntlShape,
): { value: T; label: string }[] {
    return (Object.entries(map) as [T, MessageDescriptor][]).map(([value, descriptor]) => ({ value, label: intl.formatMessage(descriptor) }));
}
