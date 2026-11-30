FROM node:22-bookworm-slim
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY src ./src
COPY public ./public
COPY views ./views
COPY migrations ./migrations
ENV NODE_ENV=production
USER node
EXPOSE 3000
CMD ["sh", "-c", "npm run migrate && exec npm start"]
