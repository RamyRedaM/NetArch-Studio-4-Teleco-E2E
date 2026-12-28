# Builds the app, then serves it as a static page. No design data leaves the browser.
FROM --platform=$BUILDPLATFORM node:22-alpine AS build
WORKDIR /app
COPY package.json ./
RUN npm install --no-audit --no-fund
COPY . .
RUN npm run build:offline && mkdir site \
  && cp NetArch-Studio-Pro-Offline.html site/index.html \
  && cp favicon.ico site/ && cp -r LICENSE licenses site/

FROM nginxinc/nginx-unprivileged:stable-alpine
COPY --from=build /app/site /usr/share/nginx/html
EXPOSE 8080
