# WandrAI AI Service

Private FastAPI service used by the backend for itinerary generation, optimization, recommendations, preprocessing, chat, and packing suggestions. It calls Hugging Face Inference through `huggingface_hub`; availability, model access, quotas, and latency depend on the selected provider/model and credentials.

## Run locally

Use Python 3.11, install `requirements.txt`, copy `.env.example` to `.env`, set `AI_SERVICE_TOKEN` to the same local value used by the backend, and start from `ai-model/`:

```sh
python -m uvicorn main:app --reload --host 127.0.0.1 --port 8001
```

Health: <http://localhost:8001/health> (503 until a model API key is set) and `/health/live` (process only). `/api/*` requests require the shared `X-Service-Token` header and should only be reachable by the backend on a private network.

## Configuration

- `LLM_BASE_URL`, `LLM_API_KEY`, `LLM_MODEL`: any OpenAI-compatible chat endpoint (default: NVIDIA API catalog, `https://integrate.api.nvidia.com/v1`, key `nvapi-…`). Confirm the provider still serves `LLM_MODEL` before release.
- `HF_API_TOKEN`, `HF_MODEL`: used only when `LLM_BASE_URL` is empty (Hugging Face Inference Providers, which need paid credits).
- `AI_SERVICE_TOKEN`: environment-specific high-entropy secret shared only with the backend.
- `BACKEND_URL`: expected backend origin for local CORS configuration.

Never put tokens into source control, prompts, responses, or logs. Production needs bounded request size/concurrency, rate and cost controls, provider timeouts, redacted observability, and a documented provider outage state.

## Output quality and truthful claims

The service requests structured JSON and includes fallback generation. A model prompt asking for real named venues does **not** verify that a venue exists, is open, or has the stated price/address. Treat model-only venue details as unverified until checked against an approved provider. Validate all output against versioned schemas and trip dates; label fallback/mock output and do not advertise generated suggestions as real-time or verified facts.

## Checks

Current lightweight CI check:

```sh
pip install -r requirements.txt
python -c "import main; assert main.app"
```

This catches missing dependencies and import-time errors only. Add schema/contract tests, deterministic provider-mocked tests, and a versioned destination-quality/safety evaluation before public launch. See the [product readiness plan](../PRODUCT_READINESS_PLAN.md#phase-2--ai-and-travel-data-quality).
