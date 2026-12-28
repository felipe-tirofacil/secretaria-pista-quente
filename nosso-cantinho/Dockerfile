FROM oven/bun:1-alpine
WORKDIR /app
RUN apk add --no-cache ffmpeg
COPY . .
ENV NODE_ENV=production
CMD ["bun", "server.ts"]
