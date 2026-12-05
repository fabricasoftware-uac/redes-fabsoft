# Stage 1: Build TypeScript & pre-bundle Remotion composition
FROM node:22-bookworm-slim AS builder

WORKDIR /app

COPY package.json package-lock.json* ./
RUN npm ci || npm install

COPY tsconfig.json remotion.config.ts ./
COPY src ./src

RUN npm run build
RUN npm run bundle:remotion

# Stage 2: Production runtime with Remotion Chromium Headless Shell
FROM node:22-bookworm-slim AS runner

WORKDIR /app

ENV NODE_ENV=production

# System libraries required by Remotion's Chromium Headless Shell
RUN apt-get update && apt-get install -y --no-install-recommends \
  libnss3 \
  libdbus-1-3 \
  libatk1.0-0 \
  libgbm-dev \
  libasound2 \
  libxrandr2 \
  libxkbcommon-dev \
  libxfixes3 \
  libxcomposite1 \
  libxdamage1 \
  libatk-bridge2.0-0 \
  libpango-1.0-0 \
  libcairo2 \
  libcups2 \
  fonts-dejavu-core \
  && rm -rf /var/lib/apt/lists/*

# Install production dependencies only (ensuring native sharp, resvg & remotion binaries match linux arch)
COPY package.json package-lock.json* ./
RUN npm ci --omit=dev || npm install --omit=dev

# Pre-download Chromium Headless Shell so runtime rendering is immediate
RUN npx remotion browser ensure

# Copy compiled output (including dist/remotion-bundle) and runtime assets
COPY --from=builder /app/dist ./dist
COPY migrations ./migrations
COPY logos ./logos

EXPOSE 3000

CMD ["node", "dist/index.js"]
