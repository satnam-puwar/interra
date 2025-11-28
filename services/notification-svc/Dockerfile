# Stage 1: Build
FROM node:22-alpine AS builder

WORKDIR /app

# Enable pnpm using corepack
RUN corepack enable && corepack prepare pnpm@latest --activate

# Optional build-time ARGs for flexibility
ARG NODE_ENV=production
ENV NODE_ENV=$NODE_ENV

COPY ./pnpm-workspace.yaml ./

# Copy the entire monorepo
COPY . .

# Install all dependencies at root including dev dependencies for build
RUN NODE_ENV=development pnpm install

# build service from root
RUN pnpm run build:notification-svc

# Stage 2: Runtime
FROM node:22-alpine AS runtime

# Expose default port
EXPOSE 3005

WORKDIR /app

# Enable pnpm
RUN corepack enable && corepack prepare pnpm@latest --activate

ARG NODE_ENV=production
ENV NODE_ENV=$NODE_ENV

# Copy built repo
COPY --from=builder /app .
COPY --from=builder /root/.local/share/pnpm /root/.local/share/pnpm

# Final working directory (root) and start command
WORKDIR /app
CMD ["pnpm", "run", "start:notification-svc"]
