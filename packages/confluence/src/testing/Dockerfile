# The local harness as an image: the fake Confluence page and its custom content API, serving the
# editor bundle a notation's app built on the host (mounted at /editor). Models persist in /data.
FROM docker.io/library/node:24-alpine
WORKDIR /harness
COPY harness-server.mjs ./
COPY page ./page
ENV PORT=5198 HARNESS_DATA_DIR=/data HARNESS_EDITOR_DIR=/editor
VOLUME /data
EXPOSE 5198
USER node
CMD ["node", "harness-server.mjs"]
