# Start from the official Node.js image (alpine = small size)
FROM node:20-alpine

# Install FFmpeg — needed by the worker for video transcoding
RUN apk add --no-cache ffmpeg

# Set working directory inside the container
WORKDIR /app

# Copy package files first (Docker caches this layer separately)
# This means npm install only re-runs when package.json changes
COPY package*.json ./

# Install dependencies
RUN npm install

# Copy the rest of the source code
COPY . .

# Expose the port our app listens on
EXPOSE 4000

# Start command
CMD ["npm", "run", "dev"]
