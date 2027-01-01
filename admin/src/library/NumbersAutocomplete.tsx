import { Autocomplete, createFilterOptions, InputBase } from "@mui/material";

interface NumbersAutocompleteProps {
    label: string;
    options: number[];
    getLabel: (number: number) => string;
    value: number[];
    onChange: (value: number[]) => void;
    multiple?: boolean;
    disabled?: boolean;
}

/** Select for seasons and episodes. Also offers a typed number that is not one of the options, because the metadata source doesn't know all of them. */
export function NumbersAutocomplete({ label, options, getLabel, value, onChange, multiple = false, disabled }: NumbersAutocompleteProps) {
    const filterOptions = createFilterOptions<number>({ stringify: getLabel });

    return (
        <Autocomplete<number, boolean>
            multiple={multiple}
            disabled={disabled}
            fullWidth
            disableCloseOnSelect={multiple}
            filterSelectedOptions={multiple}
            options={options}
            value={multiple ? value : (value[0] ?? null)}
            onChange={(_, nextValue) => onChange([nextValue].flat().filter((number) => number !== null))}
            getOptionLabel={getLabel}
            filterOptions={(allOptions, state) => {
                const filtered = filterOptions(allOptions, state);
                const typed = /^\d{1,4}$/.test(state.inputValue.trim()) ? Number(state.inputValue) : undefined;
                if (typed === undefined || value.includes(typed)) {
                    return filtered;
                }
                // The typed number comes first, not the names that also contain it
                return [typed, ...filtered.filter((number) => number !== typed)];
            }}
            renderInput={({ InputProps, inputProps, InputLabelProps: _, ...params }) => (
                <InputBase {...params} {...InputProps} inputProps={{ ...inputProps, "aria-label": label }} />
            )}
        />
    );
}
