import { DextinityConfigProvider } from "@dextinity/cms-admin";
import { unusedDamConfig } from "@src/config";
import type { Decorator } from "@storybook/react-vite";

export const DextinityConfigProviderDecorator: Decorator = (Story) => (
    <DextinityConfigProvider graphQLApiUrl="/graphql" apiUrl="" adminUrl="" dam={unusedDamConfig}>
        <Story />
    </DextinityConfigProvider>
);
