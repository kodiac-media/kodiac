import { BlockInputInterface, RootBlockInputScalar } from "@dextinity/cms-api";
import { Field, InputType } from "@nestjs/graphql";
import { Transform } from "class-transformer";
import { ValidateNested } from "class-validator";

import { HeaderContentBlock } from "../blocks/header-content.block";

@InputType()
export class HeaderInput {
    @Field(() => RootBlockInputScalar(HeaderContentBlock))
    @Transform(({ value }) => HeaderContentBlock.blockInputFactory(value), { toClassOnly: true })
    @ValidateNested()
    content: BlockInputInterface;
}
