# TheCity server: Bun + TypeScript, single process (HTTP/WebSocket, client bundled
# at runtime from client/ via Bun.build — no separate frontend build).
# LLMs are external: set *_URL in docker-compose / .env to enable, leave empty to
# run rules-only. Persistence lives in /app/data (named volume in compose).
FROM oven/bun:1.4

WORKDIR /app

# Runtime deps only: three. Client is transpiled at runtime, so @types/playwright
# (devDependencies) are not needed in the image.
COPY package.json bun.lock ./
RUN bun install --production --frozen-lockfile

# Only what server/main.ts resolves at runtime: ROOT/client, ROOT/server, ROOT/shared.
# ai/ and tools/ are host-only helpers (model servers, screenshots, ComfyUI).
COPY server ./server
COPY client ./client
COPY shared ./shared

# Volume mount point; the server creates data/, data/reports/ itself on first start.
RUN mkdir -p /app/data

EXPOSE 8420

# Port from $PORT (default 8420), data dir fixed to the volume mount.
CMD ["bun", "run", "server/main.ts", "--data", "/app/data"]
