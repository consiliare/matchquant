# Research server only (the UI is on GitHub Pages). Works on Fly, Railway, Render, a VPS.
FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY server ./server
EXPOSE 8787
ENV PORT=8787
HEALTHCHECK --interval=30s --timeout=5s CMD wget -qO- http://localhost:8787/api/health || exit 1
CMD ["node", "server/index.mjs"]
