import { AppHeaderDropdown } from "@dextinity/admin";
import { Check, Translate } from "@dextinity/admin-icons";
import { ListItemText, MenuItem, MenuList } from "@mui/material";
import { useRef, useState } from "react";
import { useIntl } from "react-intl";

interface AdminLanguageSelectProps<Language extends string> {
    languages: readonly Language[];
    value: Language;
    onChange: (language: Language) => void;
}

export function AdminLanguageSelect<Language extends string>({ languages, value, onChange }: AdminLanguageSelectProps<Language>) {
    const intl = useIntl();
    const [open, setOpen] = useState(false);
    const buttonRef = useRef<HTMLButtonElement>(null);
    const [menuWidth, setMenuWidth] = useState<number>();

    return (
        <AppHeaderDropdown
            open={open}
            onOpenChange={(open) => {
                // The width of the button depends on the language and the screen
                setMenuWidth(buttonRef.current?.offsetWidth);
                setOpen(open);
            }}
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
                            ref: buttonRef,
                            sx: {
                                width: "100%",
                                backgroundColor: open ? "grey.A200" : undefined,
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
                    // The menu continues the header, so it is dark as well
                    slotProps: {
                        paper: { sx: { minWidth: menuWidth, backgroundColor: "grey.A200", color: "common.white", borderRadius: "0 0 4px 4px" } },
                    },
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
                            sx={{
                                // Same spacing as the header button, so the names are below each other
                                gap: 2,
                                minHeight: 44,
                                paddingX: { xs: 2, md: 4 },
                                "&&": { backgroundColor: "transparent", color: "inherit" },
                                "&&:hover": { backgroundColor: "rgba(255, 255, 255, 0.08)" },
                                "&&.Mui-focusVisible": { backgroundColor: "rgba(255, 255, 255, 0.16)" },
                            }}
                        >
                            <Check sx={{ color: "primary.main", visibility: isSelected ? "visible" : "hidden" }} />
                            <ListItemText primary={getNativeLanguageName(language)} slotProps={{ primary: { variant: "body1" } }} />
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
