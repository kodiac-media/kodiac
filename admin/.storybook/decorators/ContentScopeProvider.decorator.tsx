import { ContentScopeProvider } from "@dextinity/cms-admin";
import type { Decorator } from "@storybook/react-vite";

export const ContentScopeProviderDecorator: Decorator = (Story) => <ContentScopeProvider>{() => <Story />}</ContentScopeProvider>;
