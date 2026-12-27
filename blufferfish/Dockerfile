FROM python:3.13-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY core core
COPY standin standin
COPY server server
COPY web web
USER nobody
ENV PORT=8000
# One worker only: rooms live in this process's memory
CMD ["sh", "-c", "exec uvicorn server.main:app --host 0.0.0.0 --port $PORT --workers 1 --proxy-headers --forwarded-allow-ips='*'"]
