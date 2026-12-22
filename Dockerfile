FROM node:24-alpine AS assets
ARG SCREENMATE_WEB_ORIGIN
RUN --mount=type=bind,target=/src --mount=type=secret,id=ca,target=/etc/ssl/certs/ca-certificates.crt \
    export NODE_EXTRA_CA_CERTS=/etc/ssl/certs/ca-certificates.crt && \
    mkdir /build && cd /build && cp -r /src/web /src/extension /src/backend /src/build-site.mjs . && \
    npm ci --prefix web --no-audit && npm ci --prefix extension --no-audit && node build-site.mjs && \
    mkdir /release && mv web/dist /release/web && mv extension/dist /release/dist

FROM python:3.12-slim
WORKDIR /app/backend
RUN --mount=type=bind,target=/src --mount=type=bind,from=assets,source=/release,target=/release \
    --mount=type=secret,id=ca,target=/etc/ssl/certs/ca-certificates.crt \
    pip install --no-cache-dir -r /src/backend/requirements.txt && cp -r /src/backend/. . && \
    mkdir -p ../web staticfiles && cp -r /release/web ../web/dist && \
    python -m zipfile -c ../web/dist/ScreenMate.zip /release/dist && chmod -R a+rX /app && chown 10001 staticfiles
ARG SCREENMATE_WEB_ORIGIN
ENV BUILT_ORIGIN=${SCREENMATE_WEB_ORIGIN} SCREENMATE_WEB_ORIGIN=${SCREENMATE_WEB_ORIGIN} PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
USER 10001
CMD ["python", "start.py"]
