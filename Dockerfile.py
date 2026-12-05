FROM python:3.12-slim
WORKDIR /app
COPY api/py/requirements.txt ./requirements.txt
RUN pip install --no-cache-dir -r requirements.txt uvicorn==0.34.0
COPY api ./api
COPY services ./services
EXPOSE 8001
CMD ["uvicorn", "services.analytics-py.main:app", "--host", "0.0.0.0", "--port", "8001"]
