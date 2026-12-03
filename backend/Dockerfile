FROM node:24-slim

WORKDIR /app

COPY package*.json ./
RUN npm ci --omit=dev

COPY src ./src
COPY database ./database

RUN mkdir -p /app/uploads && chown node:node /app/uploads

ENV NODE_ENV=production
ENV HOST=0.0.0.0
ENV PORT=4000

USER node

EXPOSE 4000

CMD ["npm", "start"]