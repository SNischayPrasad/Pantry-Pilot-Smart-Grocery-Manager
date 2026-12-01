FROM node:22-slim
WORKDIR /app
COPY package*.json ./
COPY apps/web/package.json apps/web/
RUN npm install -w apps/web --include-workspace-root=false
COPY apps/web apps/web
WORKDIR /app/apps/web
RUN npm run build
CMD ["npx", "next", "start", "-p", "3000"]
