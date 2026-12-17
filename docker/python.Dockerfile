FROM python:3.12-slim
WORKDIR /app
ENV PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1 PIP_DISABLE_PIP_VERSION_CHECK=1
COPY requirements.runtime.txt ./
RUN pip install --no-cache-dir -r requirements.runtime.txt && useradd --create-home --uid 10001 app
COPY services/__init__.py services/base.py services/engine.py services/analytics.py ./services/
COPY services/rules ./services/rules
USER app
EXPOSE 8181 8182
CMD ["python","-m","uvicorn","services.engine:app","--host","0.0.0.0","--port","8181","--limit-concurrency","64"]
