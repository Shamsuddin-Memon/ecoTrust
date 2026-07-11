# EcoTrust AI Verification Service
FROM python:3.11-slim

WORKDIR /app

# libgl not needed with opencv-python-headless; libgomp is required by sklearn
RUN apt-get update && apt-get install -y --no-install-recommends libgomp1 \
    && rm -rf /var/lib/apt/lists/*

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Optional deep-learning engine (large image, ~3GB extra). Enable with:
#   docker build --build-arg ENABLE_DEEPFOREST=1 ...
ARG ENABLE_DEEPFOREST=0
RUN if [ "$ENABLE_DEEPFOREST" = "1" ]; then \
      pip install --no-cache-dir torch torchvision --index-url https://download.pytorch.org/whl/cpu && \
      pip install --no-cache-dir "deepforest==1.4.*" && \
      (python -c "from deepforest import main; m = main.deepforest(); m.load_model(model_name='weecology/deepforest-tree')" || true) ; \
    fi

COPY features.py detector.py main.py ./
COPY models/ ./models/

EXPOSE 8001
CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8001"]
