FROM node:22-slim AS deps

WORKDIR /app

ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"

RUN corepack enable

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml turbo.json ./
COPY apps/mcp-server/package.json ./apps/mcp-server/package.json
RUN pnpm install --frozen-lockfile

FROM deps AS build

COPY apps/mcp-server/tsconfig.json ./apps/mcp-server/tsconfig.json
COPY apps/mcp-server/src ./apps/mcp-server/src
RUN pnpm --filter @data-mcp/mcp-server build
RUN pnpm --filter @data-mcp/mcp-server deploy --prod --legacy /prod/mcp-server

FROM node:22-slim AS runner

WORKDIR /app

ENV NODE_ENV=production
ENV PORT=8080
ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"

RUN corepack enable

COPY --from=build /prod/mcp-server ./

EXPOSE 8080

CMD ["node", "dist/index.js"]
