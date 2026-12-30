import type { User } from "@dextinity/cms-api";

/** Users of the local identity provider. They don't exist outside of development. */
export const staticUsers = {
    admin: {
        id: "3b09cc12-c7e6-4d16-b858-40a822f2c548",
        name: "Admin",
        email: "admin@example.com",
    },
    viewer: {
        id: "a0b13472-1ee5-4afc-8734-be661e60334f",
        name: "Viewer",
        email: "viewer@example.com",
    },
} satisfies Record<string, User>;
