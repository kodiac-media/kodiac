import { AppHeaderDropdown } from "@dextinity/admin";
import { Check, Translate } from "@dextinity/admin-icons";
import { ListItemText, MenuItem, MenuList } from "@mui/material";
import { useState } from "react";
import { useIntl } from "react-intl";

interface AdminLanguageSelectProps<Language extends string> {
    languages: readonly Language[];
    value: Language;
    onChange: (language: Language) => void;
}

export function AdminLanguageSelect<Language extends string>({ languages, value, onChange }: AdminLanguageSelectProps<Language>) {
    const intl = useIntl();
    const [open, setOpen] = useState(false);

    return (
        <AppHeaderDropdown
            open={open}
            onOpenChange={setOpen}
            startIcon={<Translate />}
            buttonChildren={getNativeLanguageName(value)}
            aria-haspopup="listbox"
            aria-expanded={open}
            aria-label={intl.formatMessage(
                { id: "adminLanguageSelect.button", defaultMessage: "Admin language: {language}" },
                { language: getNativeLanguageName(value) },
            )}
            slotProps={{
                // On small screens, the header has no logo, so the select fills the space up to the user menu
                root: { sx: { width: { xs: "100%", md: "auto" }, overflow: "hidden" } },
                button: {
                    slotProps: {
                        root: {
                            sx: {
                                width: "100%",
                                // The header buttons of Dextinity don't show the keyboard focus
                                "&.Mui-focusVisible": { outline: "2px solid", outlineColor: "primary.main", outlineOffset: "-2px" },
                            },
                        },
                        content: { sx: { width: "100%", justifyContent: { xs: "start", md: "center" } } },
                        endIcon: { sx: { "&:not(:first-of-type)": { marginLeft: { xs: "auto", md: 2 } } } },
                        typography: { noWrap: true },
                    },
                },
                popover: {
                    anchorOrigin: { vertical: "bottom", horizontal: "left" },
                    transformOrigin: { vertical: "top", horizontal: "left" },
                },
            }}
        >
            <MenuList
                role="listbox"
                aria-label={intl.formatMessage({ id: "adminLanguageSelect.label", defaultMessage: "Admin language" })}
                autoFocusItem
                disablePadding
                onKeyDown={(event) => {
                    if (event.key === "Tab") {
                        event.preventDefault();
                        setOpen(false);
                    }
                }}
            >
                {languages.map((language) => {
                    const isSelected = language === value;
                    return (
                        <MenuItem
                            key={language}
                            role="option"
                            aria-selected={isSelected}
                            selected={isSelected}
                            lang={language}
                            onClick={() => {
                                setOpen(false);
                                onChange(language);
                            }}
                        >
                            <ListItemText primary={getNativeLanguageName(language)} />
                            {isSelected && <Check color="primary" />}
                        </MenuItem>
                    );
                })}
            </MenuList>
        </AppHeaderDropdown>
    );
}

// Each language is named in itself, so users who switched to a language they can't read still find their own
function getNativeLanguageName(language: string): string {
    return new Intl.DisplayNames([language], { type: "language" }).of(language) ?? language;
}
