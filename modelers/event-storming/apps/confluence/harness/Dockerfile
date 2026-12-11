# The local harness as an image: the fake Confluence page and its custom content API, serving the
# board bundle built on the host (npm run build -w modelers/event-storming/apps/confluence).
# Boards persist in the volume /data.
FROM docker.io/library/node:24-alpine
WORKDIR /harness
COPY server.mjs ./
COPY public ./public
ENV PORT=5198 HARNESS_DATA_DIR=/data
VOLUME /data
EXPOSE 5198
USER node
CMD ["node", "server.mjs"]
