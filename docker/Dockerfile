FROM node:24-slim AS base
WORKDIR /app
COPY docker/entrypoint.sh /usr/local/bin/entrypoint.sh
ENTRYPOINT ["entrypoint.sh"]


FROM base AS api-build
COPY .npmrc api/package.json api/package-lock.json api/
RUN npm --prefix api ci
COPY api api
COPY media/openapi.json media/
COPY site-configs/site-configs.d.ts api/src/
RUN npm --prefix api run build && npm --prefix api prune --omit=dev

FROM base AS api
ENV NODE_ENV=production
WORKDIR /app/api
COPY docker/start-api.sh /usr/local/bin/start-api.sh
COPY --from=api-build --chown=node:node /app/api .
RUN mkdir /uploads && chown node:node /uploads
USER node
CMD ["start-api.sh"]


FROM base AS admin-build
COPY .npmrc admin/package.json admin/package-lock.json admin/
COPY admin/server/package.json admin/server/package-lock.json admin/server/
RUN npm --prefix admin ci --ignore-scripts && npm --prefix admin/server ci
COPY admin admin
COPY api/schema.gql api/block-meta.json admin/
COPY api/src/dextinity-config.json site-configs/site-configs.d.ts admin/src/
RUN npm --prefix admin run build && npm --prefix admin/server prune --omit=dev

FROM base AS admin
ENV NODE_ENV=production
WORKDIR /app/admin
COPY --from=admin-build /app/admin/server server
COPY --from=admin-build /app/admin/build build
USER node
CMD ["node", "server/index.ts"]


FROM base AS site-build
ENV NEXT_TELEMETRY_DISABLED=1
COPY .npmrc site/package.json site/package-lock.json site/
RUN npm --prefix site ci
COPY site site
COPY api/schema.gql api/block-meta.json site/
COPY api/src/dextinity-config.json site-configs/site-configs.d.ts site/src/
RUN npm --prefix site run build && npm --prefix site prune --omit=dev && rm -rf site/.next/cache

FROM base AS site
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1
WORKDIR /app/site
COPY --from=site-build /app/site/package.json /app/site/server.ts /app/site/next.config.mjs ./
COPY --from=site-build /app/site/src/dextinity-config.json src/
COPY --from=site-build /app/site/node_modules node_modules
COPY --from=site-build /app/site/public public
COPY --from=site-build /app/site/lang-compiled lang-compiled
COPY --from=site-build --chown=node:node /app/site/.next .next
USER node
CMD ["node", "server.ts"]
