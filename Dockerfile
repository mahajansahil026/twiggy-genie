FROM node:24-bookworm-slim
WORKDIR /app
COPY package*.json ./
RUN npm ci --ignore-scripts
COPY src/agent/model.mjs ./src/agent/
COPY src/storage/dataset.ts ./src/storage/
RUN npm run model && node --import tsx src/storage/dataset.ts && chown -R node:node /app/data
COPY . .
RUN npm run build && npm run build:server
USER node
ENV NODE_ENV=production HOST=0.0.0.0 PORT=4317 MALLOC_ARENA_MAX=2
EXPOSE 4317
CMD ["node","--max-old-space-size=160","build/server.mjs"]
