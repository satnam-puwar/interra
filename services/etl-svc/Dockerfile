FROM node:24-alpine AS base

# Install pnpm
RUN npm install -g pnpm@latest

# Set working directory
WORKDIR /app

# Copy workspace files
COPY pnpm-workspace.yaml package.json pnpm-lock.yaml ./
COPY tsconfig.base.json ./

# Copy lib packages
COPY lib ./lib

# Copy service
COPY services/etl-svc ./services/etl-svc

# Install dependencies
RUN pnpm install --frozen-lockfile

# Build service
WORKDIR /app/services/etl-svc
RUN pnpm run build

# Production stage
FROM node:24-alpine

RUN npm install -g pnpm@latest

WORKDIR /app

# Copy workspace files
COPY pnpm-workspace.yaml package.json pnpm-lock.yaml ./
COPY tsconfig.base.json ./

# Copy lib packages
COPY lib ./lib

# Copy service package.json
COPY services/etl-svc/package.json ./services/etl-svc/

# Install production dependencies
RUN pnpm install --frozen-lockfile --prod

# Copy built files
COPY --from=base /app/services/etl-svc/dist ./services/etl-svc/dist

WORKDIR /app/services/etl-svc

EXPOSE 3000

CMD ["node", "dist/main.js"]
