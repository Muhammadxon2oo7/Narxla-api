FROM node:22-bookworm-slim AS build
WORKDIR /app
# better-sqlite3 shu yerda yig'iladi. Ishlaydigan idishga bu asboblar o'tmaydi.
RUN apt-get update && apt-get install -y --no-install-recommends python3 make g++ && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build && npm prune --omit=dev

FROM node:22-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production PORT=3000 DATABASE_PATH=/data/narxla.db REQUIRE_SECRETS=1
RUN mkdir /data /zaxira /bozor && chown node:node /data /zaxira /bozor
COPY --from=build --chown=node:node /app ./
USER node
VOLUME /data
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s CMD node -e "fetch('http://localhost:3000/api/holat').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"
CMD ["node", "node_modules/next/dist/bin/next", "start"]
