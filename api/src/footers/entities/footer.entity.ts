import { BlockDataInterface, EntityInfo, RootBlock, RootBlockDataScalar, RootBlockEntity, RootBlockType } from "@dextinity/cms-api";
import { BaseEntity, Entity, OptionalProps, PrimaryKey, Property } from "@mikro-orm/postgresql";
import { Field, ID, ObjectType } from "@nestjs/graphql";

import { FooterContentBlock } from "../blocks/footer-content.block";

// Dextinity joins the IDs of all entities with blocks in one view, so it has to be a UUID
export const FOOTER_ID = "067e6668-96f1-40b3-9117-353783d474e3";

/** Footer of the site. The table has at most one row. */
@Entity()
@ObjectType()
@RootBlockEntity()
@EntityInfo<Footer>(`SELECT 'Footer' "name", null::text "secondaryInformation", true "visible", "id"::text "id", 'Footer' "entityName" FROM "Footer"`)
export class Footer extends BaseEntity {
    [OptionalProps]?: "id" | "updatedAt";

    @PrimaryKey({ type: "uuid" })
    @Field(() => ID)
    id: string = FOOTER_ID;

    @RootBlock(FooterContentBlock)
    @Property({ type: new RootBlockType(FooterContentBlock) })
    @Field(() => RootBlockDataScalar(FooterContentBlock))
    content: BlockDataInterface;

    @Property({ type: "timestamp with time zone", onUpdate: () => new Date() })
    @Field()
    updatedAt: Date = new Date();
}
