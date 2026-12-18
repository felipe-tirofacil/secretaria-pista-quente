FROM oven/bun:1
WORKDIR /app
COPY . .
ENV PORT=3000
CMD ["bun","server.ts"]
