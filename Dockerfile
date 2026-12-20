FROM node:24-alpine

WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev

COPY . .

ENV HOST=0.0.0.0
ENV PORT=8000
ENV SQLITE_PATH=/app/data/revcord.db

EXPOSE 8000
CMD ["npm", "start"]
