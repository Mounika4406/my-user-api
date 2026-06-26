FROM node:18-alpine
# Install curl for health check
RUN apk add --no-cache curl
WORKDIR /app
COPY package*.json ./
RUN npm install
COPY app.js ./
EXPOSE 8081
CMD ["node", "app.js"]
