# Stage 1: Build React + Vite + Tailwind frontend
FROM node:22-alpine AS client-builder
WORKDIR /app/client
COPY client/package*.json ./
RUN npm ci
COPY client/ ./
RUN npm run build

# Stage 2: Run Munim Express server + built frontend
FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3002

COPY package*.json ./
RUN npm ci --omit=dev

COPY src/ ./src/
COPY --from=client-builder /app/client/dist ./client/dist

EXPOSE 3002
CMD ["node", "src/server/index.js"]
