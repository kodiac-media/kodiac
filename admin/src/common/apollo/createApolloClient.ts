import { ApolloClient, ApolloLink, HttpLink, InMemoryCache } from "@apollo/client";
import { createErrorDialogApolloLink } from "@dextinity/admin";
import { includeInvisibleContentContext } from "@dextinity/cms-admin";
import fragmentTypes from "@src/fragmentTypes.json";

export const createApolloClient = (apiUrl: string) => {
    const httpLink = new HttpLink({
        uri: `${apiUrl}/graphql`,
    });

    const link = ApolloLink.from([createErrorDialogApolloLink(), includeInvisibleContentContext, httpLink]);

    const cache = new InMemoryCache({
        possibleTypes: fragmentTypes.possibleTypes,
        typePolicies: {
            Task: { keyFields: ["name"] },
            Query: {
                fields: {
                    // Opens a library with the data of its card, instead of waiting for the same data again
                    library: (_, { args, toReference }) => toReference({ __typename: "Library", id: args?.id }),
                },
            },
        },
    });

    return new ApolloClient({
        link,
        cache,
        defaultOptions: {
            // useQuery uses watchQuery while client.query uses query
            watchQuery: {
                fetchPolicy: "cache-and-network",
            },
        },
    });
};
