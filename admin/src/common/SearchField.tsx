import { ClearInputAdornment, messages } from "@dextinity/admin";
import { Search } from "@dextinity/admin-icons";
import { InputAdornment, InputBase, type SxProps } from "@mui/material";
import { useEffect, useRef, useState } from "react";
import { useIntl } from "react-intl";

const SEARCH_DELAY_MS = 300;

interface SearchFieldProps {
    value: string;
    /** Called shortly after the last key press */
    onChange: (value: string) => void;
    /** Placeholder and accessible name, "Search" by default */
    label?: string;
    fullWidth?: boolean;
    sx?: SxProps;
}

export function SearchField({ value, onChange, label, fullWidth, sx }: SearchFieldProps) {
    const intl = useIntl();
    const labelOrDefault = label ?? intl.formatMessage({ id: "common.searchField.search", defaultMessage: "Search" });
    const [input, setInput] = useState(value);
    const timeout = useRef<ReturnType<typeof setTimeout>>(undefined);

    // The parent can reset the search
    useEffect(() => setInput(value), [value]);
    useEffect(() => () => clearTimeout(timeout.current), []);

    return (
        <InputBase
            fullWidth={fullWidth}
            sx={sx}
            value={input}
            onChange={({ target }) => {
                setInput(target.value);
                clearTimeout(timeout.current);
                timeout.current = setTimeout(() => onChange(target.value), SEARCH_DELAY_MS);
            }}
            placeholder={labelOrDefault}
            startAdornment={
                <InputAdornment position="start">
                    <Search />
                </InputAdornment>
            }
            endAdornment={
                input && (
                    <ClearInputAdornment
                        position="end"
                        slotProps={{ buttonBase: { "aria-label": intl.formatMessage(messages.clear) } }}
                        onClick={() => {
                            clearTimeout(timeout.current);
                            setInput("");
                            onChange("");
                        }}
                    />
                )
            }
            inputProps={{ "aria-label": labelOrDefault, role: "searchbox" }}
        />
    );
}
