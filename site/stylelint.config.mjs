/** @type {import('stylelint').Config} */
export default {
    extends: ["stylelint-config-standard-scss"],
    ignoreFiles: ["storybook-static/**"],
    rules: {
        "declaration-block-no-redundant-longhand-properties": null,
        "declaration-empty-line-before": null,
        "media-feature-range-notation": "prefix",
        "shorthand-property-no-redundant-values": null,
        "selector-class-pattern": null,
        "selector-pseudo-class-no-unknown": [true, { ignorePseudoClasses: ["global"] }],
        "custom-property-pattern": null,
        "value-keyword-case": null,
        "scss/percent-placeholder-pattern": null,
        "custom-property-empty-line-before": null,

        // Only `theme.scss` contains these values, so that another theme can change them
        "color-named": "never",
        "color-no-hex": true,
        "declaration-property-value-disallowed-list": {
            "/^border.*-radius$/": ["/[1-9]\\d*px/"],
            "font-size": ["/^\\d+px/"],
        },
        "function-disallowed-list": ["/^rgba?$/", "/^hsla?$/"],

        // A theme only changes the values of variables, so components never depend on the active one
        "selector-disallowed-list": ["/data-theme/"],
    },
    overrides: [
        {
            files: ["src/styles/global.scss"],
            rules: { "selector-disallowed-list": null },
        },
        {
            files: ["src/styles/theme.scss"],
            rules: { "color-no-hex": null, "function-disallowed-list": null },
        },
    ],
};
