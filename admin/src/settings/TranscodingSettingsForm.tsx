import { gql, useMutation } from "@apollo/client";
import { Alert, CheckboxField, FieldSet, FinalForm, SelectField, SwitchField } from "@dextinity/admin";
import { ListItemText, MenuItem } from "@mui/material";
import { styled } from "@mui/material/styles";
import { InfoTooltip } from "@src/common/InfoTooltip";
import { SliderField } from "@src/common/SliderField";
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
const DEFAULT_MAX_VIDEOS = 3;
const HIGHEST_MAX_VIDEOS = 8;

type FormValues = Omit<GQLTranscodingSettingsFormFragment, "__typename" | "device" | "gpus" | "maxVideos"> & {
    device: string;
    isLimited: boolean;
    maxVideos: number;
};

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
        return {
            isVideoAllowed,
            isAudioAllowed,
            device: device ?? AUTOMATIC_DEVICE,
            quality,
            maxHeight,
            isLimited: maxVideos !== null,
            maxVideos: maxVideos ?? DEFAULT_MAX_VIDEOS,
        };
    }, [settings]);

    return (
        <FinalForm<FormValues>
            onSubmit={async ({ device, isLimited, maxVideos, ...values }) => {
                await updateSettings({
                    variables: {
                        input: {
                            ...values,
                            device: device === AUTOMATIC_DEVICE ? null : device,
                            maxVideos: isLimited ? maxVideos : null,
                        },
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
                                        defaultMessage="Converts videos that a device cannot play, or for which a lower quality is chosen in the player. Videos that need no transcoding keep their resolution and bit rate. Changes apply to everyone from the next playback on."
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
                                    label={<FormattedMessage id="settings.transcoding.quality" defaultMessage="Bit rate for everyone" />}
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
                                    label={<FormattedMessage id="settings.transcoding.maxHeight" defaultMessage="Maximum resolution for everyone" />}
                                    helperText={
                                        <FormattedMessage
                                            id="settings.transcoding.maxHeight.helperText"
                                            defaultMessage="Upper limit for the quality that viewers choose in the player."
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
                                            defaultMessage="Transcoding needs a lot of computing power. If the server already transcodes the allowed number of videos, the player asks the next viewer to try again later."
                                        />
                                    </InfoTooltip>
                                </>
                            }
                            supportText={
                                values.isLimited ? (
                                    <FormattedMessage
                                        id="settings.transcoding.limits.on"
                                        defaultMessage="{count, plural, one {At most # video at the same time} other {At most # videos at the same time}}"
                                        values={{ count: values.maxVideos }}
                                    />
                                ) : (
                                    <FormattedMessage id="settings.transcoding.limits.off" defaultMessage="No limit" />
                                )
                            }
                        >
                            <SwitchField
                                name="isLimited"
                                variant="horizontal"
                                fullWidth
                                fieldLabel={<FormattedMessage id="settings.transcoding.isLimited.field" defaultMessage="Limit" />}
                                label={<FormattedMessage id="settings.transcoding.isLimited" defaultMessage="Limit videos at the same time" />}
                                helperText={
                                    values.isLimited ? undefined : (
                                        <FormattedMessage
                                            id="settings.transcoding.isLimited.off"
                                            defaultMessage="With many viewers, videos can stutter."
                                        />
                                    )
                                }
                            />
                            {values.isLimited && (
                                <SliderField
                                    fullWidth
                                    variant="horizontal"
                                    name="maxVideos"
                                    min={1}
                                    max={HIGHEST_MAX_VIDEOS}
                                    formatValue={(count) => (
                                        <FormattedMessage
                                            id="settings.transcoding.maxVideos.value"
                                            defaultMessage="{count, plural, one {# video} other {# videos}}"
                                            values={{ count }}
                                        />
                                    )}
                                    label={<FormattedMessage id="settings.transcoding.maxVideos" defaultMessage="At most at the same time" />}
                                />
                            )}
                        </FieldSet>
                    )}
                </FieldSets>
            )}
        </FinalForm>
    );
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
