FROM python:3.12-alpine

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    HOST=0.0.0.0 \
    UI_PORT=5173 \
    RESYNC_PORT=5174

RUN addgroup -S app && adduser -S -G app app

WORKDIR /app

COPY --chown=app:app dev-spa/serve.py ./serve.py
COPY --chown=app:app dev-spa/ui ./ui
COPY --chown=app:app dev-spa/resync ./resync

USER app

EXPOSE 5173 5174

HEALTHCHECK --interval=30s --timeout=5s --start-period=5s --retries=3 \
    CMD python -c "import os, urllib.request; [urllib.request.urlopen(urllib.request.Request(f'http://127.0.0.1:{os.environ.get(k, d)}/', method='HEAD'), timeout=3) for k, d in (('UI_PORT', '5173'), ('RESYNC_PORT', '5174'))]"

CMD ["python", "serve.py"]
