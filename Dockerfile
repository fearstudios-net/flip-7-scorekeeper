# Builds the pages. The finished app needs none of these packages.
FROM node:24-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build

FROM node:24-slim
WORKDIR /app
ENV NODE_ENV=production PORT=3000 DATA_DIR=/data
COPY package.json ./
COPY shared ./shared
COPY server ./server
COPY --from=build /app/dist ./dist

# Everything worth keeping is in /data. Mount a volume there, or a new version starts empty.
RUN mkdir /data && chown node:node /data
USER node
EXPOSE 3000
HEALTHCHECK --interval=10s --timeout=5s --start-period=5s --retries=3 \
  CMD ["node", "-e", "fetch(`http://127.0.0.1:${process.env.PORT}/healthz`).then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]

# Node runs the TypeScript files as they are.
CMD ["node", "--disable-warning=ExperimentalWarning", "server/main.ts"]
