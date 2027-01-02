import { SvgUse } from "@src/common/helpers/SvgUse";
import type { GQLPageTreeNodeIcon } from "@src/graphql.generated";

interface Props {
    icon: GQLPageTreeNodeIcon | null;
    className?: string;
}

/** The icon that was chosen for a page in the admin */
export const MenuIcon = ({ icon, className }: Props) =>
    icon && <SvgUse href={`/assets/icons/menu/${icon}.svg#root`} className={className} width={18} height={18} />;
