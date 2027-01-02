import { Alert } from "@dextinity/admin";
import { DamImageBlock } from "@dextinity/cms-admin";
import { FormattedMessage } from "react-intl";

type LogoBlockType = typeof DamImageBlock;

const isEmpty = (state: Parameters<LogoBlockType["state2Output"]>[0]) =>
    state.attachedBlocks.every(({ props }) => (props as { damFile?: unknown }).damFile === undefined);

const DefaultLogoDescription = () => <FormattedMessage id="logoBlock.default" defaultMessage="Without an image, the site shows the logo of Kodiac" />;

/** Is saved as `DamImage`. The site shows the logo of Kodiac if there is no image. */
export const LogoBlock: LogoBlockType = {
    ...DamImageBlock,
    displayName: <FormattedMessage id="logoBlock.displayName" defaultMessage="Logo" />,
    AdminComponent: (props) => (
        <>
            {isEmpty(props.state) && (
                <Alert severity="info" sx={{ marginBottom: 4 }}>
                    <DefaultLogoDescription />
                </Alert>
            )}
            <DamImageBlock.AdminComponent {...props} />
        </>
    ),
    previewContent: (state, context) =>
        isEmpty(state) ? [{ type: "text", content: <DefaultLogoDescription /> }] : DamImageBlock.previewContent(state, context),
};
