# Órbita Kids — imagen de producción (PWA compilada + API en un solo servicio).
#   docker build -t orbita-kids .
#   docker run -p 4173:4173 -e TRUST_PROXY=1 orbita-kids

# 1) Compila la PWA (necesita las dependencias de desarrollo).
FROM node:22-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build

# 2) Imagen final: solo lo necesario para ejecutar.
FROM node:22-slim
ENV NODE_ENV=production PORT=4173 DB_PATH=/data/orbita.sqlite TRUST_PROXY=1
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund
COPY --from=build /app/dist ./dist
COPY server ./server
RUN mkdir -p /data && chown -R node:node /data /app
USER node
EXPOSE 4173
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s CMD node -e "fetch('http://localhost:'+process.env.PORT+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "--disable-warning=ExperimentalWarning", "server/index.js"]
