import { RequiredPermission, validateNotModified } from "@dextinity/cms-api";
import { EntityManager } from "@mikro-orm/postgresql";
import { Args, Mutation, Query, Resolver } from "@nestjs/graphql";

import { HeaderInput } from "./dto/header.input";
import { Header, HEADER_ID } from "./entities/header.entity";

@Resolver(() => Header)
@RequiredPermission(["pageTree"], { skipScopeCheck: true })
export class HeaderResolver {
    constructor(private readonly entityManager: EntityManager) {}

    @Query(() => Header, { nullable: true, description: "Is `null` until the header was saved for the first time" })
    async header(): Promise<Header | null> {
        return this.entityManager.findOne(Header, HEADER_ID);
    }

    @Mutation(() => Header)
    async saveHeader(
        @Args("input", { type: () => HeaderInput }) input: HeaderInput,
        @Args("lastUpdatedAt", { type: () => Date, nullable: true }) lastUpdatedAt?: Date,
    ): Promise<Header> {
        const content = input.content.transformToBlockData();

        let header = await this.entityManager.findOne(Header, HEADER_ID);
        if (header) {
            if (lastUpdatedAt) {
                validateNotModified(header, lastUpdatedAt);
            }
            header.assign({ content });
        } else {
            header = this.entityManager.create(Header, { content });
            this.entityManager.persist(header);
        }
        await this.entityManager.flush();

        return header;
    }
}
