import { BlockInputInterface, RootBlockInputScalar } from "@dextinity/cms-api";
import { Field, InputType } from "@nestjs/graphql";
import { Transform } from "class-transformer";
import { ValidateNested } from "class-validator";

import { FooterContentBlock } from "../blocks/footer-content.block";

@InputType()
export class FooterInput {
    @Field(() => RootBlockInputScalar(FooterContentBlock))
    @Transform(({ value }) => FooterContentBlock.blockInputFactory(value), { toClassOnly: true })
    @ValidateNested()
    content: BlockInputInterface;
}
