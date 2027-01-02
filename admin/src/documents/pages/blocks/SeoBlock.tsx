import { Button, messages, SelectField, SwitchField, TextAreaField, TextField } from "@dextinity/admin";
import { Add, Delete } from "@dextinity/admin-icons";
import { type BlockInterface, BlocksFinalForm, createBlockSkeleton } from "@dextinity/cms-admin";
import { IconButton, Stack } from "@mui/material";
import type { SeoBlockData, SeoBlockInput } from "@src/blocks.generated";
import { BlockSection } from "@src/common/blocks/BlockSection";
import { createTranslatableEnum } from "@src/common/enums/createTranslatableEnum";
import { useField } from "react-final-form";
import { defineMessage, FormattedMessage, useIntl } from "react-intl";

const { options: changeFrequencyOptions } = createTranslatableEnum<SeoBlockData["changeFrequency"]>({
    always: defineMessage({ id: "seoBlock.changeFrequency.always", defaultMessage: "Always" }),
    hourly: defineMessage({ id: "seoBlock.changeFrequency.hourly", defaultMessage: "Hourly" }),
    daily: defineMessage({ id: "seoBlock.changeFrequency.daily", defaultMessage: "Daily" }),
    weekly: defineMessage({ id: "seoBlock.changeFrequency.weekly", defaultMessage: "Weekly" }),
    monthly: defineMessage({ id: "seoBlock.changeFrequency.monthly", defaultMessage: "Monthly" }),
    yearly: defineMessage({ id: "seoBlock.changeFrequency.yearly", defaultMessage: "Yearly" }),
    never: defineMessage({ id: "seoBlock.changeFrequency.never", defaultMessage: "Never" }),
});

const priorities: Array<SeoBlockData["priority"]> = ["0_0", "0_1", "0_2", "0_3", "0_4", "0_5", "0_6", "0_7", "0_8", "0_9", "1_0"];

/** The SEO block of Dextinity always has an image from the DAM, which Kodiac doesn't have. */
export const SeoBlock: BlockInterface<SeoBlockData, SeoBlockData, SeoBlockInput> = {
    ...createBlockSkeleton(),
    name: "Seo",
    displayName: <FormattedMessage id="seoBlock.displayName" defaultMessage="SEO" />,
    defaultValues: () => ({ noIndex: false, priority: "0_5", changeFrequency: "weekly", alternativeLinks: [] }),
    definesOwnPadding: true,
    AdminComponent: function SeoAdminComponent({ state, updateState }) {
        const intl = useIntl();

        return (
            <BlocksFinalForm<SeoBlockData> initialValues={state} onSubmit={(values) => updateState((previous) => ({ ...previous, ...values }))}>
                <BlockSection title={<FormattedMessage id="seoBlock.metaTags" defaultMessage="Meta tags" />}>
                    <TextField name="htmlTitle" fullWidth label={<FormattedMessage id="seoBlock.htmlTitle" defaultMessage="HTML title" />} />
                    <TextAreaField
                        name="metaDescription"
                        fullWidth
                        label={<FormattedMessage id="seoBlock.metaDescription" defaultMessage="Meta description" />}
                    />
                </BlockSection>
                <BlockSection title={<FormattedMessage id="seoBlock.openGraph" defaultMessage="Open Graph" />}>
                    <TextField name="openGraphTitle" fullWidth label={<FormattedMessage id="seoBlock.openGraphTitle" defaultMessage="Title" />} />
                    <TextAreaField
                        name="openGraphDescription"
                        fullWidth
                        label={<FormattedMessage id="seoBlock.openGraphDescription" defaultMessage="Description" />}
                    />
                </BlockSection>
                <BlockSection title={<FormattedMessage id="seoBlock.searchEngines" defaultMessage="Search engines" />}>
                    <SwitchField
                        name="noIndex"
                        fullWidth
                        label={<FormattedMessage id="seoBlock.noIndex" defaultMessage="Hide the page from search engines" />}
                    />
                    <SelectField
                        name="priority"
                        fullWidth
                        required
                        label={<FormattedMessage id="seoBlock.priority" defaultMessage="Priority" />}
                        options={priorities.map((value) => ({
                            value,
                            label: intl.formatNumber(Number(value.replace("_", ".")), { minimumFractionDigits: 1 }),
                        }))}
                    />
                    <SelectField
                        name="changeFrequency"
                        fullWidth
                        required
                        label={<FormattedMessage id="seoBlock.changeFrequency" defaultMessage="Change frequency" />}
                        options={changeFrequencyOptions}
                    />
                    <TextField
                        name="canonicalUrl"
                        fullWidth
                        label={<FormattedMessage id="seoBlock.canonicalUrl" defaultMessage="Canonical URL" />}
                        validate={validateUrl}
                    />
                </BlockSection>
                <BlockSection title={<FormattedMessage id="seoBlock.structuredData" defaultMessage="Structured data" />}>
                    <TextAreaField
                        name="structuredData"
                        fullWidth
                        minRows={6}
                        label={<FormattedMessage id="seoBlock.jsonLd" defaultMessage="JSON-LD" />}
                        validate={validateJson}
                    />
                </BlockSection>
                <BlockSection title={<FormattedMessage id="seoBlock.alternativeLinks" defaultMessage="Alternative links" />}>
                    <AlternativeLinksFields />
                </BlockSection>
            </BlocksFinalForm>
        );
    },
    previewContent: () => [],
    extractTextContents: ({ htmlTitle, metaDescription, openGraphTitle, openGraphDescription }) =>
        [htmlTitle, metaDescription, openGraphTitle, openGraphDescription].filter((text) => text !== undefined),
};

function AlternativeLinksFields() {
    const {
        input: { value, onChange },
    } = useField<SeoBlockData["alternativeLinks"]>("alternativeLinks");
    const links = value || [];

    return (
        <>
            {links.map((_, index) => (
                <Stack key={index} direction="row" spacing={2} sx={{ alignItems: "flex-start", marginBottom: 4 }}>
                    <TextField
                        name={`alternativeLinks[${index}].code`}
                        label={<FormattedMessage id="seoBlock.alternativeLinks.code" defaultMessage="Language code" />}
                        placeholder="en-US"
                    />
                    <TextField
                        name={`alternativeLinks[${index}].url`}
                        fullWidth
                        label={<FormattedMessage id="seoBlock.alternativeLinks.url" defaultMessage="URL" />}
                        validate={validateUrl}
                    />
                    <IconButton sx={{ marginTop: 5 }} onClick={() => onChange(links.filter((_, otherIndex) => otherIndex !== index))}>
                        <Delete />
                    </IconButton>
                </Stack>
            ))}
            <Button variant="textDark" startIcon={<Add />} onClick={() => onChange([...links, {}])}>
                <FormattedMessage {...messages.add} />
            </Button>
        </>
    );
}

function validateUrl(value: string | undefined) {
    if (value && !(/^https?:\/\//.test(value) && URL.canParse(value))) {
        return <FormattedMessage id="seoBlock.invalidUrl" defaultMessage="Enter a URL that starts with https:// or http://" />;
    }
}

function validateJson(value: string | undefined) {
    try {
        if (value) {
            JSON.parse(value);
        }
    } catch {
        return <FormattedMessage id="seoBlock.invalidJson" defaultMessage="Enter valid JSON" />;
    }
}
