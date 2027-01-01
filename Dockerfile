FROM node:24-bookworm-slim
ENV NODE_ENV=production HOST=0.0.0.0 PORT=8080 DATA_DIR=/var/lib/reelcraft
WORKDIR /app
RUN mkdir -p /var/lib/reelcraft && chown node:node /var/lib/reelcraft && chmod 700 /var/lib/reelcraft
COPY package.json ./
COPY public/preview/ ./public/preview/
COPY server/production/ ./server/production/
USER node
EXPOSE 8080
VOLUME ["/var/lib/reelcraft"]
HEALTHCHECK --interval=30s --timeout=5s --start-period=5s --retries=3 CMD ["node", "-e", "fetch('http://127.0.0.1:'+process.env.PORT+'/healthz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"]
CMD ["node", "server/production/main.mjs"]
