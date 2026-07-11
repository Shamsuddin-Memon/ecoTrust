# EcoTrust REST API
FROM node:18-alpine

WORKDIR /app

COPY package*.json ./
RUN npm install --omit=dev

COPY src ./src
COPY seed-assets ./seed-assets

ENV NODE_ENV=production
EXPOSE 5000

# seeds demo data (idempotent) then starts the API
CMD ["sh", "-c", "if [ \"$SEED_ON_START\" = \"true\" ]; then node src/seed.js || true; fi && node src/server.js"]
