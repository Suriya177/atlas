# One Dockerfile for every Node.js workload. Build from services/:
#   docker build --build-arg SERVICE=order-service -t atlas/order-service .
# SERVICE is migrate, user-service, catalog-service, order-service or notification-worker.
# The outbox relay uses the order-service image with the command "node dist/relay.js".

# Both build stages run on the build machine: the packages are plain JavaScript,
# so other architectures need no emulation.
FROM --platform=$BUILDPLATFORM node:26-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY shared/package.json shared/
COPY migrate/package.json migrate/
COPY user-service/package.json user-service/
COPY catalog-service/package.json catalog-service/
COPY order-service/package.json order-service/
COPY notification-worker/package.json notification-worker/
RUN npm ci
COPY . .
RUN npm run build

FROM --platform=$BUILDPLATFORM node:26-alpine AS dependencies
ARG SERVICE
WORKDIR /app
COPY --from=build /app/package.json /app/package-lock.json ./
COPY --from=build /app/shared/package.json shared/
COPY --from=build /app/${SERVICE}/package.json ${SERVICE}/
RUN npm ci --omit=dev --workspace=@atlas/shared --workspace=@atlas/${SERVICE}

FROM node:26-alpine
ARG SERVICE
ENV NODE_ENV=production
# Added to Node's trust store, for direct TLS connections to Aurora.
ADD --chmod=0644 https://truststore.pki.rds.amazonaws.com/global/global-bundle.pem /etc/ssl/rds-global-bundle.pem
ENV NODE_EXTRA_CA_CERTS=/etc/ssl/rds-global-bundle.pem
WORKDIR /app
COPY --from=dependencies /app ./
COPY --from=build /app/shared/dist shared/dist
COPY --from=build /app/${SERVICE}/dist ${SERVICE}/dist
# The migration image also needs its SQL files; other images get an empty match.
COPY --from=build /app/${SERVICE}/sq[l] ${SERVICE}/sql/
WORKDIR /app/${SERVICE}
USER 1000:1000
EXPOSE 8080 8081
CMD ["node", "dist/main.js"]
