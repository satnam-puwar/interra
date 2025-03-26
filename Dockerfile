FROM node:22-alpine3.21

WORKDIR /app
COPY dist/* .

ENV NODE_ENV=production
EXPOSE 3000

CMD ["node", "core-api.cjs"]