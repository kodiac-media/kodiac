import { gql, useQuery } from "@apollo/client";
import { Field } from "@dextinity/admin";
import { Autocomplete, FormHelperText, InputBase } from "@mui/material";
import { useState } from "react";
import { FormattedMessage } from "react-intl";

import type { GQLMediaFoldersQuery, GQLMediaFoldersQueryVariables } from "./FolderField.generated";

const mediaFoldersQuery = gql`
    query MediaFolders($parent: String!) {
        mediaFolders(parent: $parent)
    }
`;

export function FolderField() {
    return (
        <Field<string>
            required
            fullWidth
            variant="horizontal"
            name="folder"
            label={<FormattedMessage id="library.folder" defaultMessage="Folder" />}
            helperText={
                <FormattedMessage
                    id="library.folder.helperText"
                    defaultMessage="Relative to the media folder of the server. Type a slash to see the folders below, for example “disk1/”."
                />
            }
        >
            {({ input }) => <FolderInput {...input} />}
        </Field>
    );
}

interface FolderInputProps {
    name: string;
    value: string;
    onChange: (value: string) => void;
}

function FolderInput({ name, value = "", onChange }: FolderInputProps) {
    const [open, setOpen] = useState(false);
    const parent = value.slice(0, Math.max(value.lastIndexOf("/"), 0));
    const { data, loading } = useQuery<GQLMediaFoldersQuery, GQLMediaFoldersQueryVariables>(mediaFoldersQuery, {
        variables: { parent },
        fetchPolicy: "cache-and-network",
    });
    const options = (data?.mediaFolders ?? []).map((folder) => (parent ? `${parent}/${folder}` : folder));

    return (
        <>
            <Autocomplete
                freeSolo
                fullWidth
                open={open}
                onOpen={() => setOpen(true)}
                onClose={() => setOpen(false)}
                loading={loading}
                options={options}
                inputValue={value}
                onInputChange={(event, newValue, reason) => {
                    // The reset on mount would clear the value of the form
                    if (event && (reason !== "reset" || newValue)) {
                        onChange(newValue);
                    }
                }}
                renderInput={({ InputProps, inputProps }) => (
                    <InputBase {...InputProps} inputProps={{ ...inputProps, "aria-label": name }} name={name} fullWidth />
                )}
            />
            {data?.mediaFolders === null && (
                <FormHelperText error>
                    <FormattedMessage
                        id="library.folder.mediaServiceUnavailable"
                        defaultMessage="The folders cannot be loaded, because the media service is not running or outdated. Restart it."
                    />
                </FormHelperText>
            )}
            {data?.mediaFolders?.length === 0 && parent === "" && (
                <FormHelperText error>
                    <FormattedMessage
                        id="library.folder.noFolders"
                        defaultMessage="The media folder of the server does not exist or contains no folders."
                    />
                </FormHelperText>
            )}
        </>
    );
}
