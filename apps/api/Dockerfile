# 在仓库根目录执行：docker build -f apps/api/Dockerfile .
FROM public.ecr.aws/docker/library/node:26-slim AS build
WORKDIR /repo
RUN npm install --global pnpm@12.30.1
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api/package.json apps/api/
RUN pnpm install --frozen-lockfile --filter @exam/api
COPY tsconfig.base.json ./
COPY apps/api apps/api
RUN pnpm --filter @exam/api build \
  && pnpm --filter @exam/api deploy --prod --legacy /out

FROM public.ecr.aws/docker/library/node:26-slim
RUN apt-get update && apt-get upgrade -y && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY --from=build /out/package.json ./
COPY --from=build /out/node_modules ./node_modules
COPY --from=build /repo/apps/api/dist ./dist
# 正在运行的版本，由 /api/health 返回
ARG APP_VERSION=unknown
ENV NODE_ENV=production APP_VERSION=$APP_VERSION
USER node
EXPOSE 8080
CMD ["node", "dist/main.js"]
