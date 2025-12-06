# Research Lens Playground - Backend

Python backend for generating client-friendly investment explanations using LLMs (cloud via Anthropic Claude or local via Ollama).

## Quick Start

### 1. Set up Python environment

```powershell
cd backend

# Create virtual environment
python -m venv venv

# Activate it (PowerShell)
.\venv\Scripts\Activate.ps1

# Or (Command Prompt)
.\venv\Scripts\activate.bat

# Install dependencies
pip install -r requirements.txt
```

### 2. Configure environment variables

```powershell
# Copy the example file
copy .env.example .env

# Edit .env and configure your settings
notepad .env
```

**For Cloud LLM (Claude):** Get your API key from https://console.anthropic.com/

**For Local LLM (Ollama):** See the Local LLM Setup section below.

### 3. Run the server

```powershell
# From the backend directory with venv activated
python main.py

# Or using uvicorn directly
uvicorn main:app --reload --port 8001
```

The API will be available at `http://localhost:8001`.

### 4. Test the API

Open http://localhost:8001/docs for the interactive Swagger UI.

Or use curl:

```powershell
# Test with cloud LLM
curl -X POST http://localhost:8001/explain-investment `
  -H "Content-Type: application/json" `
  -d '{"description": "European bank ETF", "tags": "Banks, Europe", "model_source": "cloud"}'

# Test with local LLM (requires Ollama running)
curl -X POST http://localhost:8001/explain-investment `
  -H "Content-Type: application/json" `
  -d '{"description": "European bank ETF", "tags": "Banks, Europe", "model_source": "local"}'
```

## Local LLM Setup (Ollama)

### 1. Install Ollama

Download and install from: https://ollama.ai/download

Ollama runs as a background service automatically after installation.

### 2. Pull models

```powershell
# Recommended: Best quality for investment summaries (4.7GB)
ollama pull llama3.1:8b

# Alternative: Faster, good for testing (2.3GB)
ollama pull phi3:mini
```

### 3. Configure

In your `.env` file:
```ini
OLLAMA_MODEL=llama3.1:8b
```

### 4. Verify

Check the health endpoint to confirm Ollama is detected:
```powershell
curl http://localhost:8001/health
```

You should see:
```json
{
  "local_llm_available": true,
  "local_llm_model": "llama3.1:8b",
  "local_llm_status": "ready"
}
```

### Performance Notes

- **CPU inference is slow**: Expect 30-60+ seconds per response with 8B models
- **First request is slower**: Model loads into memory on first use
- **Smaller models are faster**: `phi3:mini` responds in ~15-30 seconds on CPU

## Project Structure

```
backend/
├── main.py              # FastAPI app and endpoints
├── config.py            # Environment configuration
├── requirements.txt     # Python dependencies
├── .env.example         # Environment template
├── .env                 # Your local config (git-ignored)
│
├── llm/                 # LLM client modules
│   ├── __init__.py
│   ├── base.py          # Abstract LLM interface
│   ├── cloud.py         # Anthropic Claude client
│   └── local.py         # Ollama client
│
├── indexing/            # Document processing (Stage 2)
│   ├── __init__.py
│   ├── document_loader.py  # PDF/TXT extraction
│   └── chunker.py       # Text chunking
│
└── retrieval/           # RAG retrieval (Stage 2)
    ├── __init__.py
    ├── vector_store.py  # ChromaDB wrapper
    └── retriever.py     # High-level retrieval
```

## API Endpoints

### `POST /explain-investment`

Generate investment explanation bullets.

**Request:**
```json
{
  "description": "European bank ETF focused on large-cap holdings...",
  "tags": "Banks, Europe, Financials",
  "model_source": "cloud"  // or "local" for Ollama
}
```

**Response:**
```json
{
  "explanation": "• European banks benefit from...\n• Large-cap financials offer..."
}
```

### `GET /health`

Health check endpoint.

**Response:**
```json
{
  "status": "healthy",
  "cloud_llm_available": true,
  "local_llm_available": true,
  "local_llm_model": "llama3.1:8b",
  "local_llm_status": "ready",
  "retrieval_available": false
}
```

## Configuration

| Variable | Description | Default |
|----------|-------------|---------|
| `ANTHROPIC_API_KEY` | Anthropic API key for Claude | (required for cloud) |
| `DEFAULT_MODEL` | Claude model to use | `claude-3-5-sonnet-20241022` |
| `OLLAMA_BASE_URL` | Ollama server URL | `http://localhost:11434` |
| `OLLAMA_MODEL` | Local model to use | `llama3.1:8b` |
| `MAX_TOKENS` | Max response tokens | `1024` |
| `TEMPERATURE` | LLM temperature | `0.3` |
| `PORT` | Server port | `8001` |
| `CORS_ORIGINS` | Allowed origins | `localhost:5173,3000,8080` |

## Stage 2: RAG Implementation (Coming Next)

The architecture is ready for retrieval-augmented generation:

1. **Indexing**: `indexing/document_loader.py` and `chunker.py` will extract and chunk documents from your research corpus.

2. **Embedding**: Will use `sentence-transformers` with a model like `all-MiniLM-L6-v2` for fast, local embeddings.

3. **Vector Store**: ChromaDB in `retrieval/vector_store.py` will store and search embeddings.

4. **Retrieval**: `retrieval/retriever.py` will find relevant chunks and pass them to the LLM.

## Development

```powershell
# Run with auto-reload
uvicorn main:app --reload --port 8001

# Run tests (when implemented)
pytest
```

## Troubleshooting

**"Cloud LLM not available"**: Check that `ANTHROPIC_API_KEY` is set correctly in `.env`.

**"Cannot connect to Ollama"**: Ensure Ollama is installed and running. Check with `ollama list`.

**"Model not found"**: Pull the model first with `ollama pull <model-name>`.

**CORS errors**: Ensure your frontend is running on a port listed in `CORS_ORIGINS`.

**Slow responses with local LLM**: This is expected on CPU. Use `phi3:mini` for faster responses, or consider a GPU machine for production use.

**Import errors**: Make sure you're running from the `backend/` directory with the virtual environment activated.
