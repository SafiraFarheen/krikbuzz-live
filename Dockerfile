FROM node:22-alpine AS builder
WORKDIR /app

# Copy workspace manifests
COPY package.json package-lock.json* ./
COPY packages/shared/package.json ./packages/shared/
COPY server/package.json ./server/

# Install dependencies (shared + server only)
RUN npm install --workspace=packages/shared --workspace=server

# Copy source & Prisma schema
COPY packages/shared ./packages/shared
COPY server ./server

# Build shared types, generate Prisma client, and compile server
RUN npm run build --workspace=packages/shared \
 && npm run db:generate --workspace=server \
 && npm run build --workspace=server

FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production

COPY --from=builder /app/package.json ./
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/packages/shared/dist ./packages/shared/dist
COPY --from=builder /app/packages/shared/package.json ./packages/shared/package.json
COPY --from=builder /app/server/dist ./server/dist
COPY --from=builder /app/server/package.json ./server/package.json
COPY --from=builder /app/server/prisma ./server/prisma

EXPOSE 4000
CMD ["sh", "-c", "cd server && npx prisma db push --skip-generate && node dist/index.js"]
