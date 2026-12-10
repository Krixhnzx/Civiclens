FROM node:24-bookworm-slim

WORKDIR /app

RUN apt-get update \
  && apt-get install -y --no-install-recommends python3 python3-venv \
  && rm -rf /var/lib/apt/lists/*

COPY requirements.txt ./
RUN python3 -m venv /opt/civic-venv \
  && /opt/civic-venv/bin/pip install --no-cache-dir -r requirements.txt

COPY frontend/package.json frontend/package-lock.json ./frontend/
RUN npm ci --prefix frontend

COPY frontend/ ./frontend/
COPY analysis.mjs server.mjs schema.sql image_quality.py ./
RUN npm --prefix frontend run build

ENV CIVIC_HOST=0.0.0.0
ENV CIVIC_PYTHON=/opt/civic-venv/bin/python
ENV NODE_ENV=production

EXPOSE 3000
CMD ["node", "server.mjs"]
