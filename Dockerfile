# Serves the built and tested app as a static page. No design data leaves the browser.
# After a source change, run "npm run build:offline" first.
FROM nginxinc/nginx-unprivileged:stable-alpine
COPY NetArch-Studio-Pro-Offline.html /usr/share/nginx/html/index.html
COPY favicon.ico LICENSE /usr/share/nginx/html/
COPY licenses /usr/share/nginx/html/licenses
EXPOSE 8080
