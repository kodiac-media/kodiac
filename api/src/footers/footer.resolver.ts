import { RequiredPermission, validateNotModified } from "@dextinity/cms-api";
import { EntityManager } from "@mikro-orm/postgresql";
import { Args, Mutation, Query, Resolver } from "@nestjs/graphql";

import { FooterInput } from "./dto/footer.input";
import { Footer, FOOTER_ID } from "./entities/footer.entity";

@Resolver(() => Footer)
@RequiredPermission(["pageTree"], { skipScopeCheck: true })
export class FooterResolver {
    constructor(private readonly entityManager: EntityManager) {}

    @Query(() => Footer, { nullable: true, description: "Is `null` until the footer was saved for the first time" })
    async footer(): Promise<Footer | null> {
        return this.entityManager.findOne(Footer, FOOTER_ID);
    }

    @Mutation(() => Footer)
    async saveFooter(
        @Args("input", { type: () => FooterInput }) input: FooterInput,
        @Args("lastUpdatedAt", { type: () => Date, nullable: true }) lastUpdatedAt?: Date,
    ): Promise<Footer> {
        const content = input.content.transformToBlockData();

        let footer = await this.entityManager.findOne(Footer, FOOTER_ID);
        if (footer) {
            if (lastUpdatedAt) {
                validateNotModified(footer, lastUpdatedAt);
            }
            footer.assign({ content });
        } else {
            footer = this.entityManager.create(Footer, { content });
            this.entityManager.persist(footer);
        }
        await this.entityManager.flush();

        return footer;
    }
}
