# =============================================================================
# Vyutpatti · Production Multi-Stage Dockerfile for Google Cloud Run (Gen2)
# Serves both React frontend (client/dist) and Express + Gemini API backend.
# Mounts persistent Google Cloud Storage bucket at /data via Cloud Run Volume.
# =============================================================================

# Stage 1: Build Client & Server
FROM node:22-slim AS builder
WORKDIR /app

COPY client/package*.json ./client/
COPY server/package*.json ./server/
RUN npm --prefix client ci && npm --prefix server ci

COPY client ./client
COPY server ./server
COPY shared ./shared
# Copy only the shared desktop webdata subset from docs/webdata (single source of truth)
COPY docs/webdata/font_maps.json \
     docs/webdata/project_stats.json \
     docs/webdata/tangut_buddhist_fewshot_bank.json \
     docs/webdata/tangut_buddhist_lexicon.json \
     docs/webdata/tangut_cangjie.json.gz \
     docs/webdata/tangut_catalog_2024.json \
     docs/webdata/tangut_chars.json \
     docs/webdata/tangut_philology_ext.json.gz \
     docs/webdata/tangut_verb_dictionary.json \
     docs/webdata/wenhai_index.json \
     ./docs/webdata/
COPY docs/webdata/mkpoli ./docs/webdata/mkpoli
COPY docs/webdata/vyutpatti-shapes ./docs/webdata/vyutpatti-shapes
COPY docs/fonts ./docs/fonts
COPY docs/wasm/chimera.wasm ./docs/wasm/chimera.wasm
RUN npm --prefix client run build && npm --prefix server run build

# Stage 2: Minimal Production Runtime
FROM node:22-slim AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV PORT=8080
ENV VYUTPATTI_DATA_DIR=/data

RUN apt-get update && apt-get install -y --no-install-recommends python3 && rm -rf /var/lib/apt/lists/*

COPY package.json ./package.json
COPY server/package*.json ./server/
RUN npm --prefix server ci --omit=dev

COPY --from=builder /app/shared/package.json ./shared/package.json
COPY --from=builder /app/shared/dist ./shared/dist
COPY --from=builder /app/server/dist ./server/dist
COPY --from=builder /app/client/dist ./client/dist
COPY server/philology ./server/philology

RUN mkdir -p /data && chown -R node:node /app /data

USER node

EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 8080) + '/api/health').then((r) => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "server/dist/index.js"]
