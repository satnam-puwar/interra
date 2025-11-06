FROM node:20-alpine AS builder

WORKDIR /app

# Copy package files
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY services/event-log-svc/package.json ./services/event-log-svc/
COPY lib/authz/package.json ./lib/authz/
COPY lib/errors/package.json ./lib/errors/
COPY lib/shared-domain/package.json ./lib/shared-domain/

# Install dependencies
RUN npm install -g pnpm && pnpm install --frozen-lockfile

# Copy source code
COPY . .

# Build the service
RUN pnpm build:event-log-svc

FROM node:20-alpine AS runtime

WORKDIR /app

# Copy built application
COPY --from=builder /app/dist/event-log-svc.cjs ./event-log-svc.cjs
COPY --from=builder /app/node_modules ./node_modules

# Create non-root user
RUN addgroup -g 1001 -S app && \
    adduser -S app -u 1001 -G app

USER app

EXPOSE 3003

HEALTHCHECK --interval=30s --timeout=10s --start-period=5s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider http://localhost:3003/health || exit 1

CMD ["node", "event-log-svc.cjs"]