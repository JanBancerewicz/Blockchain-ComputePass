FROM node:22-bookworm-slim
WORKDIR /workspace
COPY package.json package-lock.json ./
COPY apps/web/package.json apps/web/
COPY packages/contracts/package.json packages/contracts/
COPY packages/client/package.json packages/client/
RUN npm ci --no-fund --no-audit
COPY . .
RUN npm run compile && mkdir -p apps/web/public apps/web/node_modules && chown -R node:node apps/web/public apps/web/node_modules packages/contracts/artifacts packages/contracts/cache
USER node
