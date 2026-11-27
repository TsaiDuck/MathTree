FROM node:24-alpine

WORKDIR /app

ENV CI=true

COPY package.json package-lock.json ./
RUN npm ci

COPY . .
RUN mkdir -p /app/publish

CMD ["npm", "run", "watch"]
