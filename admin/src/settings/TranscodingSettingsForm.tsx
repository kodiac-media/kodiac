import { gql, useMutation } from "@apollo/client";
import { Alert, CheckboxField, FieldSet, FinalForm, NumberField, SelectField, SwitchField } from "@dextinity/admin";
import { ListItemText, MenuItem } from "@mui/material";
import { styled } from "@mui/material/styles";
import { InfoTooltip } from "@src/common/InfoTooltip";
import type { GQLTranscodingQuality } from "@src/graphql.generated";
import isEqual from "lodash.isequal";
import { type ReactNode, useMemo } from "react";
import { FormattedMessage } from "react-intl";

import { transcodingQualityOptions } from "./enums/TranscodingQuality";
import type {
    GQLTranscodingSettingsFormFragment,
    GQLUpdateTranscodingSettingsMutation,
    GQLUpdateTranscodingSettingsMutationVariables,
} from "./TranscodingSettingsForm.generated";

export const transcodingSettingsFragment = gql`
    fragment TranscodingSettingsForm on TranscodingSettings {
        isVideoAllowed
        isAudioAllowed
        device
        quality
        maxHeight
        maxVideos
        gpus {
            id
            name
        }
    }
`;

const updateTranscodingSettingsMutation = gql`
    mutation UpdateTranscodingSettings($input: TranscodingSettingsInput!) {
        updateTranscodingSettings(input: $input) {
            isVideoAllowed
        }
    }
`;

const AUTOMATIC_DEVICE = "automatic";
const CPU_DEVICE = "cpu";
const HEIGHTS = [1080, 720, 480];
const MAX_VIDEOS = 20;

type FormValues = Omit<GQLTranscodingSettingsFormFragment, "__typename" | "device" | "gpus"> & { device: string };

const qualityDescriptions: Record<GQLTranscodingQuality, ReactNode> = {
    high: (
        <FormattedMessage
            id="settings.transcodingQuality.description.high"
            defaultMessage="Finer details, but videos need up to 16 Mbit/s in 1080p."
        />
    ),
    balanced: <FormattedMessage id="settings.transcodingQuality.description.balanced" defaultMessage="Good picture with up to 10 Mbit/s in 1080p." />,
    dataSaver: (
        <FormattedMessage
            id="settings.transcodingQuality.description.dataSaver"
            defaultMessage="For slow connections, with up to 6 Mbit/s in 1080p."
        />
    ),
};

interface ExplainedOption {
    value: string;
    label: ReactNode;
    description?: ReactNode;
}

function getDeviceOptions({ device, gpus }: GQLTranscodingSettingsFormFragment): ExplainedOption[] {
    const isGpuMissing = device && device !== CPU_DEVICE && !gpus?.some(({ id }) => id === device);
    return [
        {
            value: AUTOMATIC_DEVICE,
            label: <FormattedMessage id="settings.transcoding.device.automatic" defaultMessage="Automatic" />,
            description: (
                <FormattedMessage
                    id="settings.transcoding.device.automatic.description"
                    defaultMessage="Uses the GPU if there is one, otherwise the CPU."
                />
            ),
        },
        ...(gpus ?? []).map(({ id, name }) => ({ value: id, label: name })),
        ...(isGpuMissing
            ? [
                  {
                      value: device,
                      label: <FormattedMessage id="settings.transcoding.device.missingGpu" defaultMessage="Selected GPU (not found)" />,
                      description: (
                          <FormattedMessage
                              id="settings.transcoding.device.missingGpu.description"
                              defaultMessage="The CPU is used until the GPU is available again."
                          />
                      ),
                  },
              ]
            : []),
        {
            value: CPU_DEVICE,
            label: <FormattedMessage id="settings.transcoding.device.cpu" defaultMessage="CPU" />,
            description: (
                <FormattedMessage
                    id="settings.transcoding.device.cpu.description"
                    defaultMessage="Much slower than a GPU and puts a high load on the server."
                />
            ),
        },
    ];
}

interface TranscodingSettingsFormProps {
    settings: GQLTranscodingSettingsFormFragment;
}

/** The mutation loads the query of `SettingsPage` again. */
export function TranscodingSettingsForm({ settings }: TranscodingSettingsFormProps) {
    const [updateSettings] = useMutation<GQLUpdateTranscodingSettingsMutation, GQLUpdateTranscodingSettingsMutationVariables>(
        updateTranscodingSettingsMutation,
        { refetchQueries: ["SettingsPage"], awaitRefetchQueries: true },
    );
    const initialValues = useMemo<FormValues>(() => {
        const { isVideoAllowed, isAudioAllowed, device, quality, maxHeight, maxVideos } = settings;
        return { isVideoAllowed, isAudioAllowed, device: device ?? AUTOMATIC_DEVICE, quality, maxHeight, maxVideos };
    }, [settings]);

    return (
        <FinalForm<FormValues>
            onSubmit={async ({ device, maxVideos, ...values }) => {
                await updateSettings({
                    variables: {
                        input: { ...values, device: device === AUTOMATIC_DEVICE ? null : device, maxVideos: maxVideos ?? null },
                    },
                });
            }}
            mode="edit"
            initialValues={initialValues}
            initialValuesEqual={isEqual}
            subscription={{ values: true }}
        >
            {({ values }) => (
                <FieldSets>
                    <FieldSet
                        initiallyExpanded
                        title={
                            <>
                                <FormattedMessage id="settings.transcoding.title" defaultMessage="Transcoding" />
                                <InfoTooltip>
                                    <FormattedMessage
                                        id="settings.transcoding.info"
                                        defaultMessage="Converts videos that a device cannot play, or for which a lower quality is chosen in the player. Changes apply to everyone who watches, from the next playback on."
                                    />
                                </InfoTooltip>
                            </>
                        }
                    >
                        {settings.gpus === null && (
                            <Alert severity="warning">
                                <FormattedMessage
                                    id="settings.transcoding.unavailable"
                                    defaultMessage="The media service cannot be reached, so the available GPUs are unknown."
                                />
                            </Alert>
                        )}
                        <CheckboxField
                            name="isAudioAllowed"
                            variant="horizontal"
                            fullWidth
                            fieldLabel={<FormattedMessage id="settings.transcoding.audio" defaultMessage="Audio" />}
                            label={<FormattedMessage id="settings.transcoding.isAudioAllowed" defaultMessage="Allow audio transcoding" />}
                            helperText={
                                <FormattedMessage
                                    id="settings.transcoding.isAudioAllowed.helperText"
                                    defaultMessage="Hardly needs computing power."
                                />
                            }
                        />
                        <SwitchField
                            name="isVideoAllowed"
                            variant="horizontal"
                            fullWidth
                            fieldLabel={<FormattedMessage id="settings.transcoding.video" defaultMessage="Video" />}
                            label={<FormattedMessage id="settings.transcoding.isVideoAllowed" defaultMessage="Allow video transcoding" />}
                        />
                        {values.isVideoAllowed && (
                            <>
                                <ExplainedSelectField
                                    name="device"
                                    label={<FormattedMessage id="settings.transcoding.device" defaultMessage="Device" />}
                                    options={getDeviceOptions(settings)}
                                />
                                <ExplainedSelectField
                                    name="quality"
                                    label={<FormattedMessage id="settings.transcoding.quality" defaultMessage="Quality" />}
                                    options={transcodingQualityOptions.map((option) => ({
                                        ...option,
                                        description: qualityDescriptions[option.value],
                                    }))}
                                />
                                <SelectField<number>
                                    required
                                    fullWidth
                                    variant="horizontal"
                                    name="maxHeight"
                                    label={<FormattedMessage id="settings.transcoding.maxHeight" defaultMessage="Highest resolution" />}
                                    helperText={
                                        <FormattedMessage
                                            id="settings.transcoding.maxHeight.helperText"
                                            defaultMessage="Videos that need no transcoding keep their resolution."
                                        />
                                    }
                                    options={HEIGHTS.map((height) => ({ value: height, label: `${height}p` }))}
                                />
                            </>
                        )}
                    </FieldSet>
                    {values.isVideoAllowed && (
                        <FieldSet
                            initiallyExpanded={false}
                            title={
                                <>
                                    <FormattedMessage id="settings.transcoding.limits" defaultMessage="Transcoding limits" />
                                    <InfoTooltip>
                                        <FormattedMessage
                                            id="settings.transcoding.limits.info"
                                            defaultMessage="Protects the server from too much load. If the limit is reached, the player asks to try again later."
                                        />
                                    </InfoTooltip>
                                </>
                            }
                            supportText={
                                values.maxVideos ? (
                                    <FormattedMessage
                                        id="settings.transcoding.limits.changed"
                                        defaultMessage="{count, plural, one {At most # video at the same time} other {At most # videos at the same time}}"
                                        values={{ count: values.maxVideos }}
                                    />
                                ) : undefined
                            }
                        >
                            <NumberField
                                fullWidth
                                variant="horizontal"
                                name="maxVideos"
                                label={<FormattedMessage id="settings.transcoding.maxVideos" defaultMessage="Videos at the same time" />}
                                helperText={
                                    <FormattedMessage
                                        id="settings.transcoding.maxVideos.helperText"
                                        defaultMessage="Without a value, 4 with a GPU and 2 with the CPU"
                                    />
                                }
                                validate={validateMaxVideos}
                            />
                        </FieldSet>
                    )}
                </FieldSets>
            )}
        </FinalForm>
    );
}

function validateMaxVideos(value?: number | null): ReactNode {
    return value !== undefined && value !== null && !(Number.isInteger(value) && value >= 1 && value <= MAX_VIDEOS) ? (
        <FormattedMessage
            id="settings.transcoding.maxVideos.error"
            defaultMessage="Must be a whole number from 1 to {max}"
            values={{ max: MAX_VIDEOS }}
        />
    ) : undefined;
}

interface ExplainedSelectFieldProps {
    name: string;
    label: ReactNode;
    options: ExplainedOption[];
}

function ExplainedSelectField({ name, label, options }: ExplainedSelectFieldProps) {
    return (
        <SelectField<string>
            required
            fullWidth
            variant="horizontal"
            name={name}
            label={label}
            componentsProps={{ finalFormSelect: { renderValue: (selected) => options.find(({ value }) => value === selected)?.label } }}
        >
            {options.map(({ value, label, description }) => (
                <MenuItem key={value} value={value} sx={{ whiteSpace: "normal" }}>
                    <ListItemText primary={label} secondary={description} />
                </MenuItem>
            ))}
        </SelectField>
    );
}

const FieldSets = styled("div")(({ theme }) => ({
    display: "grid",
    gap: theme.spacing(4),
    // An expanded section would add its own margin
    "&&& > *": { margin: 0 },
}));
