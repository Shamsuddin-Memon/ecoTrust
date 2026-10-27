# EcoTrust REST API
FROM node:18-alpine

WORKDIR /app

COPY package*.json ./
RUN npm install --omit=dev

COPY src ./src
COPY scripts ./scripts
COPY seed-assets ./seed-assets

ENV NODE_ENV=production
EXPOSE 5000

HEALTHCHECK --interval=15s --timeout=5s --start-period=40s --retries=10 \
  CMD node -e "fetch('http://127.0.0.1:5000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

# seeds demo data (idempotent) then starts the API
CMD ["sh", "-c", "if [ \"$SEED_ON_START\" = \"true\" ]; then node src/seed.js || true; fi && node src/server.js"]
