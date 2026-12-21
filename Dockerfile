# Single image: builds the web UI and the Go API, which serves web/dist itself.
# Runtime layout mirrors the repo (api/, data/, web/dist/) because the server
# resolves ../data/atp-data-export and ../web/dist relative to its working dir.

FROM node:22-alpine AS web
WORKDIR /src/web
COPY web/package.json web/package-lock.json ./
RUN npm ci
COPY web/ ./
RUN npm run build

FROM golang:1.27 AS api
WORKDIR /src/api
COPY api/go.mod api/go.sum ./
RUN go mod download
COPY api/ ./
RUN CGO_ENABLED=0 go build -trimpath -o /out/server ./cmd/server

FROM gcr.io/distroless/static-debian12:nonroot
WORKDIR /app/api
ARG BUILD_COMMIT=unknown
ENV BUILD_COMMIT=$BUILD_COMMIT
COPY --from=api /out/server /app/api/server
COPY data/atp-data-export /app/data/atp-data-export
COPY --from=web /src/web/dist /app/web/dist
# Cloud Run injects PORT (default 8080 in the server).
EXPOSE 8080
ENTRYPOINT ["/app/api/server"]
