FROM node:24-alpine AS build
WORKDIR /game
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build && npm prune --omit=dev

FROM node:24-alpine
WORKDIR /game
COPY --from=build /game/package.json /game/server.js ./
COPY --from=build /game/node_modules node_modules
COPY --from=build /game/src src
COPY --from=build /game/dist dist
ENV HOST=0.0.0.0 PORT=8080
EXPOSE 8080
USER node
CMD ["node", "server.js"]
