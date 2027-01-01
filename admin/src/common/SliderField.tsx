import { Field, type FieldProps } from "@dextinity/admin";
import { Slider, Stack, Typography } from "@mui/material";
import { type ReactNode, useId, useState } from "react";
import type { FieldRenderProps } from "react-final-form";

interface SliderOptions {
    min: number;
    max: number;
    /** Next to the slider, for example with a unit */
    formatValue?: (value: number) => ReactNode;
}

interface SliderFieldProps extends Pick<FieldProps<number, HTMLElement>, "fullWidth" | "helperText" | "label" | "variant">, SliderOptions {
    name: string;
}

/** For a whole number in a small range. The form only changes when the slider is released. */
export function SliderField({ min, max, formatValue, label, ...fieldProps }: SliderFieldProps) {
    const labelId = useId();
    return (
        <Field<number, HTMLElement> {...fieldProps} label={<span id={labelId}>{label}</span>}>
            {({ input }: FieldRenderProps<number, HTMLElement>) => (
                <SliderInput input={input} labelId={labelId} min={min} max={max} formatValue={formatValue} />
            )}
        </Field>
    );
}

interface SliderInputProps extends SliderOptions, Pick<FieldRenderProps<number, HTMLElement>, "input"> {
    labelId: string;
}

function SliderInput({ input: { name, value, onChange }, labelId, min, max, formatValue = String }: SliderInputProps) {
    const [draggedValue, setDraggedValue] = useState<number>();
    const shownValue = draggedValue ?? value;

    return (
        <Stack direction="row" spacing={4} sx={{ alignItems: "center", minHeight: 40, paddingLeft: 2 }}>
            <Slider
                aria-labelledby={labelId}
                name={name}
                value={shownValue}
                min={min}
                max={max}
                onChange={(_, newValue) => setDraggedValue(newValue as number)}
                onChangeCommitted={(_, newValue) => {
                    setDraggedValue(undefined);
                    onChange(newValue);
                }}
            />
            <Typography sx={{ flex: "none", minWidth: "6em", fontVariantNumeric: "tabular-nums" }}>{formatValue(shownValue)}</Typography>
        </Stack>
    );
}
