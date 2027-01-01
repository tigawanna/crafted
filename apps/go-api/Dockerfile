# Context is this folder, not the repo root: the server needs nothing else.
FROM golang:1.27-alpine AS build
WORKDIR /src
# Modules first, so editing a .go file does not download them again.
COPY go.mod go.sum ./
RUN go mod download
COPY main.go ./
COPY internal ./internal
RUN CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o /sync .

FROM gcr.io/distroless/static-debian12:nonroot
COPY --from=build /sync /sync
ENV PORT=8080
USER nonroot:nonroot
EXPOSE 8080
ENTRYPOINT ["/sync"]
