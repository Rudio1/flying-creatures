FROM node:22-alpine AS montar
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production PORT=3000
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY --from=montar /app/dist ./dist
COPY --from=montar /app/dist-servidor ./dist-servidor
USER node
EXPOSE 3000
CMD ["node", "dist-servidor/index.js"]
