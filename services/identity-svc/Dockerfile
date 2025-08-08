# Stage 1: Build
FROM node:22-alpine AS builder

WORKDIR /app

# Enable pnpm via corepack
RUN corepack enable && corepack prepare pnpm@latest --activate

COPY . .
RUN pnpm install --frozen-lockfile
RUN pnpm build:identity-svc

# Stage 2: Production
FROM node:22-alpine AS production

WORKDIR /app

# Copy built files from builder
COPY --from=builder /app/dist ./

# Create a non-root user and use it
RUN addgroup -S appgroup && adduser -S appuser -G appgroup
USER appuser

ENV NODE_ENV=production
EXPOSE 3000

# added hash to check the folder change detection#
CMD ["node", "/app/core-api.cjs"]