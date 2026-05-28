FROM node:20-alpine

# FFmpeg is the core tool — install it
RUN apk add --no-cache ffmpeg

WORKDIR /app

COPY package*.json ./
RUN npm install

COPY . .

# Temp folder for FFmpeg to write HLS segments
RUN mkdir -p /tmp/streamify

CMD ["npm", "run", "dev"]
