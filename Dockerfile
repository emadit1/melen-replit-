FROM node:20-slim
WORKDIR /app

RUN corepack enable && corepack prepare pnpm@latest --activate

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY tsconfig.json tsconfig.base.json ./
COPY lib/ ./lib/
COPY artifacts/ ./artifacts/

RUN pnpm install --frozen-lockfile

RUN pnpm --filter ./artifacts/helpdesk build
RUN pnpm --filter ./artifacts/api-server build

ENV NODE_ENV=production
ENV PORT=8080
EXPOSE 8080

CMD ["sh", "-c", "cd /app/lib/db && pnpm push && cd /app && node artifacts/api-server/dist/index.cjs"]
