FROM node:24-bookworm-slim as node
FROM moby/buildkit:rootless as buildkit

FROM jenkins/inbound-agent:bookworm-jdk21

USER root
COPY --from=node /usr/local/bin/node /usr/local/bin/node
COPY --from=node /usr/local/lib/node_modules /usr/local/lib/node_modules

RUN ln -s ../lib/node_modules/npm/bin/npm-cli.js /usr/local/bin/npm \
  && ln -s ../lib/node_modules/npx/bin/npx-cli.js /usr/local/bin/npx

COPY --from=buildkit /usr/bin/buildctl /usr/local/bin/buildctl

USER jenkins