import type { FunctionComponent, ReactNode } from "react";
import { FormattedMessage, type MessageDescriptor } from "react-intl";

interface TranslatableEnum<T extends string> {
    Component: FunctionComponent<{ value: T }>;
    messageDescriptorMap: Record<T, MessageDescriptor>;
    options: { value: T; label: ReactNode }[];
}

export function createTranslatableEnum<T extends string>(messageDescriptorMap: Record<T, MessageDescriptor>): TranslatableEnum<T> {
    const values = Object.keys(messageDescriptorMap) as T[];
    return {
        Component: ({ value }) => <FormattedMessage {...messageDescriptorMap[value]} />,
        messageDescriptorMap,
        options: values.map((value) => ({ value, label: <FormattedMessage {...messageDescriptorMap[value]} /> })),
    };
}
