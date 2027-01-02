# Serves the built and tested app as a static page. No design data leaves the browser.
# After a source change, run "npm run build:offline" first so the HTML and CSP hashes match.
FROM nginxinc/nginx-unprivileged:stable-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY security-headers.conf /etc/nginx/conf.d/security-headers.inc
COPY NetArch-Studio-Pro-Offline.html /usr/share/nginx/html/index.html
COPY favicon.ico LICENSE NOTICE /usr/share/nginx/html/
COPY licenses /usr/share/nginx/html/licenses
EXPOSE 8080
