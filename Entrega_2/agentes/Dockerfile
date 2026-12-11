FROM python:3.11-slim-bookworm
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
WORKDIR /app
COPY agentes/requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY agentes/ /app/
COPY ontologia/ /app/ontologia/
COPY pruebas/ /app/pruebas/
COPY mongo/reglas.json /app/pruebas/reglas.json
CMD ["python", "iniciar.py"]
