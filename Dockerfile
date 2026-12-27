FROM node:22-slim AS builder
WORKDIR /app
ENV NODE_ENV=development

# Prisma 6 requires OpenSSL on slim Debian images
RUN apt-get update -y && apt-get install -y --no-install-recommends openssl ca-certificates \
 && rm -rf /var/lib/apt/lists/*

# Copy workspace manifests (fresh Linux lock resolution avoids stale win32 optional deps)
COPY package.json ./
COPY packages/shared/package.json ./packages/shared/
COPY server/package.json ./server/
COPY client/package.json ./client/

# Install ALL workspace dependencies (including devDependencies: typescript 5.8, prisma, @types/*)
RUN npm install --include=dev --workspace=packages/shared --workspace=server

# Copy source & Prisma schema
COPY packages/shared ./packages/shared
COPY server ./server

# Build shared types, generate Prisma client, and compile server
RUN npm run build --workspace=packages/shared \
 && npm run db:generate --workspace=server \
 && npm run build --workspace=server

FROM node:22-slim AS runner
WORKDIR /app
ENV NODE_ENV=production

RUN apt-get update -y && apt-get install -y --no-install-recommends openssl ca-certificates \
 && rm -rf /var/lib/apt/lists/*

COPY --from=builder /app/package.json ./
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/packages/shared/dist ./packages/shared/dist
COPY --from=builder /app/packages/shared/package.json ./packages/shared/package.json
COPY --from=builder /app/server/dist ./server/dist
COPY --from=builder /app/server/package.json ./server/package.json
COPY --from=builder /app/server/prisma ./server/prisma

EXPOSE 4000
CMD ["sh", "-c", "cd server && (npx prisma db push --skip-generate || echo '[boot] prisma db push skipped, using existing schema') && node dist/index.js"]
