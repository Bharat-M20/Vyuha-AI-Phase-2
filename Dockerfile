FROM node:24-bookworm-slim AS web
WORKDIR /web
COPY frontend/vyuha-ai/package*.json ./
RUN --mount=type=secret,id=npm_ca if [ -f /run/secrets/npm_ca ]; then export NODE_EXTRA_CA_CERTS=/run/secrets/npm_ca; fi; npm ci --no-audit --fetch-retries=1
COPY frontend/vyuha-ai/ ./
RUN npm run build

FROM node:24-bookworm-slim
ENV NODE_ENV=production SERVE_UI=true PORT=5000
WORKDIR /app/backend
COPY --chown=node:node backend/package*.json ./
RUN --mount=type=secret,id=npm_ca if [ -f /run/secrets/npm_ca ]; then export NODE_EXTRA_CA_CERTS=/run/secrets/npm_ca; fi; npm ci --no-audit --fetch-retries=1 --omit=dev
COPY --chown=node:node backend/src ./src
COPY --chown=node:node --from=web /web/dist /app/frontend/vyuha-ai/dist
USER node
EXPOSE 5000
CMD ["node","src/server.js"]
