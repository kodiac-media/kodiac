import { existsSync, readFileSync } from "node:fs";

import { buildSchema, type GraphQLEnumType } from "graphql";
import { expect, it } from "vitest";

it("has a file for every icon of the API", () => {
    const schema = buildSchema(readFileSync("schema.gql").toString());
    const icons = (schema.getType("PageTreeNodeIcon") as GraphQLEnumType).getValues().map(({ name }) => name);

    expect(icons.length).toBeGreaterThan(0);
    expect(icons.filter((icon) => !existsSync(`public/assets/icons/menu/${icon}.svg`))).toEqual([]);
});
