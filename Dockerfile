FROM node:24-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build && npm prune --omit=dev
FROM node:24-alpine
WORKDIR /app
COPY --from=build /app/node_modules/ws node_modules/ws
COPY --from=build /app/dist/client dist/client
COPY package.json race.js ./
COPY server server
USER node
ENV PORT=3000
EXPOSE 3000
CMD ["node","server/index.js"]
