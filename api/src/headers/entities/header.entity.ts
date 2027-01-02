import { BlockDataInterface, EntityInfo, RootBlock, RootBlockDataScalar, RootBlockEntity, RootBlockType } from "@dextinity/cms-api";
import { BaseEntity, Entity, OptionalProps, PrimaryKey, Property } from "@mikro-orm/postgresql";
import { Field, ID, ObjectType } from "@nestjs/graphql";

import { HeaderContentBlock } from "../blocks/header-content.block";

// Dextinity joins the IDs of all entities with blocks in one view, so it has to be a UUID
export const HEADER_ID = "5f0c1c0e-6c1d-4b8e-9d5b-2f6a3d1e7c40";

/** Header of the site. The table has at most one row. */
@Entity()
@ObjectType()
@RootBlockEntity()
@EntityInfo<Header>(`SELECT 'Header' "name", null::text "secondaryInformation", true "visible", "id"::text "id", 'Header' "entityName" FROM "Header"`)
export class Header extends BaseEntity {
    [OptionalProps]?: "id" | "updatedAt";

    @PrimaryKey({ type: "uuid" })
    @Field(() => ID)
    id: string = HEADER_ID;

    @RootBlock(HeaderContentBlock)
    @Property({ type: new RootBlockType(HeaderContentBlock) })
    @Field(() => RootBlockDataScalar(HeaderContentBlock))
    content: BlockDataInterface;

    @Property({ type: "timestamp with time zone", onUpdate: () => new Date() })
    @Field()
    updatedAt: Date = new Date();
}
