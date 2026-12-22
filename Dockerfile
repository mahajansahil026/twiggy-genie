FROM node:24-bookworm-slim
WORKDIR /app
COPY package*.json ./
RUN npm ci --ignore-scripts
COPY . .
RUN npm run model && npm run build && node --import tsx dataset.ts && chown -R node:node /app/data
USER node
ENV NODE_ENV=production HOST=0.0.0.0 PORT=4317
EXPOSE 4317
CMD ["node","--import","tsx","server.ts"]
