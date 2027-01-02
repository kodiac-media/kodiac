import { Field, messages, Tooltip } from "@dextinity/admin";
import { Delete } from "@dextinity/admin-icons";
import { IconButton, InputBase, Stack } from "@mui/material";
import type { ReactNode } from "react";
import { useIntl } from "react-intl";

/** Form value of a saved secret. The API never returns the secret itself. */
export const SAVED_SECRET = "••••••••••••••••";

interface SecretFieldProps {
    name: string;
    label: ReactNode;
    helperText?: ReactNode;
    validate?: (value: string | undefined) => ReactNode;
}

export function SecretField(props: SecretFieldProps) {
    const removeLabel = useIntl().formatMessage(messages.remove);

    return (
        <Field<string> fullWidth variant="horizontal" {...props}>
            {({ input: { value = "", onChange, ...input } }) => {
                const isSaved = value === SAVED_SECRET;
                return (
                    <Stack direction="row" spacing={2} alignItems="center">
                        <InputBase
                            {...input}
                            fullWidth
                            type="password"
                            autoComplete="new-password"
                            value={value}
                            onChange={(event) => onChange(event.target.value || undefined)}
                            readOnly={isSaved}
                        />
                        {isSaved && (
                            <Tooltip title={removeLabel}>
                                <IconButton aria-label={removeLabel} onClick={() => onChange(undefined)}>
                                    <Delete />
                                </IconButton>
                            </Tooltip>
                        )}
                    </Stack>
                );
            }}
        </Field>
    );
}
