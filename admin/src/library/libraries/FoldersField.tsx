import { gql, useQuery } from "@apollo/client";
import { Field } from "@dextinity/admin";
import { ChevronDown } from "@dextinity/admin-icons";
import { Autocomplete, Checkbox, FormHelperText, InputBase, MenuItem } from "@mui/material";
import { useState } from "react";
import { FormattedMessage } from "react-intl";

import type { GQLMediaFoldersQuery, GQLMediaFoldersQueryVariables } from "./FoldersField.generated";

const mediaFoldersQuery = gql`
    query MediaFolders($parent: String!) {
        mediaFolders(parent: $parent)
    }
`;

export function FoldersField() {
    return (
        <Field<string[]>
            required
            fullWidth
            variant="horizontal"
            name="folders"
            label={<FormattedMessage id="library.folders" defaultMessage="Folders" />}
            helperText={
                <FormattedMessage
                    id="library.folders.helperText"
                    defaultMessage="Relative to the media folder of the server. A slash shows the folders below, for example “disk1/”."
                />
            }
        >
            {({ input }) => <FoldersInput {...input} />}
        </Field>
    );
}

interface FoldersInputProps {
    name: string;
    value?: string[];
    onChange: (value: string[]) => void;
}

function FoldersInput({ name, value, onChange }: FoldersInputProps) {
    // The value of an empty field is an empty string
    const selected = value || [];
    const [inputValue, setInputValue] = useState("");
    const parentPrefix = inputValue.slice(0, inputValue.lastIndexOf("/") + 1);
    const { data, loading } = useQuery<GQLMediaFoldersQuery, GQLMediaFoldersQueryVariables>(mediaFoldersQuery, {
        variables: { parent: parentPrefix.slice(0, -1) },
        fetchPolicy: "cache-and-network",
    });
    const folders = (data?.mediaFolders ?? []).map((folder) => `${parentPrefix}${folder}`);

    return (
        <>
            <Autocomplete
                multiple
                fullWidth
                disableCloseOnSelect
                popupIcon={<ChevronDown />}
                loading={loading}
                loadingText={<FormattedMessage id="library.folders.loading" defaultMessage="Loading folders …" />}
                noOptionsText={<FormattedMessage id="library.folders.noOptions" defaultMessage="No folders found" />}
                options={[...new Set([...folders, ...selected])]}
                value={selected}
                onChange={(_, newValue) => onChange(newValue)}
                inputValue={inputValue}
                onInputChange={(_, newValue, reason) => {
                    if (reason === "input") {
                        setInputValue(newValue);
                    } else if (reason === "blur" || reason === "clear") {
                        setInputValue("");
                    } else if (reason === "selectOption") {
                        // Keeps showing the same folders, so that more of them can be selected
                        setInputValue(parentPrefix);
                    }
                }}
                renderOption={({ key, ...props }, folder, { selected }) => (
                    <MenuItem key={key} {...props}>
                        <Checkbox checked={selected} tabIndex={-1} />
                        {folder}
                    </MenuItem>
                )}
                renderInput={({ InputProps, inputProps }) => (
                    <InputBase {...InputProps} inputProps={{ ...inputProps, "aria-label": name }} name={name} fullWidth />
                )}
            />
            {data?.mediaFolders === null && (
                <FormHelperText error>
                    <FormattedMessage
                        id="library.folders.mediaServiceUnavailable"
                        defaultMessage="The folders cannot be loaded, because the media service is not running or outdated."
                    />
                </FormHelperText>
            )}
            {data?.mediaFolders?.length === 0 && parentPrefix === "" && (
                <FormHelperText error>
                    <FormattedMessage
                        id="library.folders.noFolders"
                        defaultMessage="The media folder of the server does not exist or contains no folders."
                    />
                </FormHelperText>
            )}
        </>
    );
}
