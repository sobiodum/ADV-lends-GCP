# Investment Insight Generator - Architecture & Design Documentation

**Last Updated**: 2025-12-07
**Status**: Production-ready (Stages 1-5 Complete + Query History System)

---

## Table of Contents

1. [Executive Summary](#executive-summary)
2. [Architecture Overview](#architecture-overview)
3. [Current State Assessment](#current-state-assessment)
4. [Technology Stack](#technology-stack)
5. [Configuration Guide](#configuration-guide)
6. [API Documentation](#api-documentation)
7. [LLM Selection Guide](#llm-selection-guide)
8. [Development Workflow](#development-workflow)
9. [Deployment](#deployment)
10. [Future Roadmap](#future-roadmap)

---

## Executive Summary

The **Investment Insight Generator** (aka "Research Lens Playground") is a full-stack web application that generates client-friendly investment explanations using Large Language Models (LLMs). It supports both cloud-based LLMs (Claude via Anthropic API) and local LLMs (via Ollama).

**Purpose**: Help investment analysts quickly generate professional, concise bullet-point explanations of investment themes, opportunities, and ETFs for client communication.

**Current Capabilities**:
- ✅ Generate 3-5 bullet points explaining any investment
- ✅ Choose between cloud (Claude) or local (Ollama) LLMs
- ✅ Fine-tune with temperature and bullet count controls
- ✅ Tag investments by sector/region/theme
- ✅ Copy results to clipboard for easy use
- ✅ Real-time loading indicators and elapsed time tracking
- ✅ Full error handling and model metadata display

**RAG Features (Stage 2 + 3 - COMPLETE)**:
- ✅ Local-first RAG with ChromaDB + Sentence Transformers
- ✅ Multi-format document support: PDF, MSG, TXT, MD, CSV, XLSX, DOCX
- ✅ Bloomberg email parsing with Topics extraction
- ✅ Hybrid search: 70% semantic relevance + 30% recency (configurable)
- ✅ Debug retrieval endpoint to inspect chunks without LLM
- ✅ Context viewer to see exact chunks sent to LLM
- ✅ Markdown answer formatting
- ✅ Topic-based filtering
- ✅ Query logging to JSONL
- ✅ OpenAI integration (GPT-4o) as alternative to local LLMs
- ✅ Dedicated RAG UI at /rag with model info and weight sliders

---

## Architecture Overview

### System Diagram

```
┌─────────────────────────────────────────────────────────────────┐
│                         USER BROWSER                            │
│                    http://localhost:5173                        │
└────────────────────────────┬────────────────────────────────────┘
                             │
                             │ HTTP/JSON
                             ▼
┌─────────────────────────────────────────────────────────────────┐
│                    FRONTEND (React/Vite)                        │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐          │
│  │ InputPanel   │  │ OutputPanel  │  │  API Client  │          │
│  │ (Form)       │  │ (Results)    │  │  (api.ts)    │          │
│  └──────────────┘  └──────────────┘  └──────┬───────┘          │
└───────────────────────────────────────────────┼──────────────────┘
                             │
                             │ POST /explain-investment
                             │ GET /models
                             │ GET /health
                             ▼
┌─────────────────────────────────────────────────────────────────┐
│                  BACKEND (FastAPI/Python)                       │
│                   http://localhost:5174                         │
│                                                                 │
│  ┌───────────────────────────────────────────────────────┐     │
│  │  API Routes (main.py)                                  │     │
│  │  • POST /explain-investment                            │     │
│  │  • GET /models                                         │     │
│  │  • GET /health                                         │     │
│  └────────────────────┬──────────────────────────────────┘     │
│                       │                                         │
│                       ▼                                         │
│  ┌───────────────────────────────────────────────────────┐     │
│  │  LLM Abstraction Layer                                 │     │
│  │  ┌──────────────┐              ┌──────────────┐       │     │
│  │  │ CloudLLM     │              │ LocalLLM     │       │     │
│  │  │ Client       │              │ Client       │       │     │
│  │  │ (cloud.py)   │              │ (local.py)   │       │     │
│  │  └──────┬───────┘              └──────┬───────┘       │     │
│  └─────────┼──────────────────────────────┼──────────────┘     │
└────────────┼──────────────────────────────┼───────────────────┘
             │                              │
             ▼                              ▼
┌────────────────────────┐    ┌────────────────────────┐
│   Anthropic Claude     │    │  Ollama (localhost)    │
│   (API via Internet)   │    │  • llama3.1:8b         │
│   • claude-sonnet-4    │    │  • llama3.1:70b        │
│   • claude-3.5-sonnet  │    │  • phi3:medium         │
└────────────────────────┘    └────────────────────────┘
```

### Data Flow

1. User enters investment description (or custom prompt) in frontend form
2. User selects model source (cloud vs local) and specific model
3. User adjusts temperature (0.0-1.0) and bullet count (3 or 5)
4. **Optional**: User enables "Use custom prompt" mode in Advanced Options
5. Frontend sends POST request to `/explain-investment`
6. Backend selects appropriate LLM client (cloud or local)
7. LLM client generates explanation with specified parameters:
   - **Standard mode**: Uses investment analyst system prompt + structured formatting
   - **Custom prompt mode**: Bypasses system prompt, uses description as raw LLM prompt
8. Backend returns explanation + metadata (model used, time, tokens)
9. Frontend displays results with loading state and copy functionality

---

## Current State Assessment

### What's Excellent ✅

**Frontend (React/Vite/TypeScript)**:
- **Component Architecture**: Clean separation between InputPanel, OutputPanel, and Index page
- **UX Polish**: Professional loading states, elapsed time counter (important for slow local models), error messages
- **Feature Complete**: All UI controls work (model selection, temperature, bullets, tags, copy-to-clipboard)
- **Modern Stack**: React 18, Vite 5, shadcn-ui (Radix UI + Tailwind CSS)
- **Responsive Design**: Works on desktop and mobile

**Backend (FastAPI/Python)**:
- **LLM Abstraction**: Excellent abstract base class with two clean implementations
- **Async/Await**: Proper async patterns throughout for performance
- **Error Handling**: Comprehensive error handling in cloud LLM client
- **Type Safety**: Pydantic models for all requests/responses
- **Health Checks**: `/health` endpoint for debugging LLM availability
- **Dynamic Model Discovery**: Ollama models queried at runtime

**API Design**:
- **REST**: Simple, well-documented REST API
- **Schema Validation**: Pydantic ensures type safety
- **CORS**: Properly configured for local development

### What Was Fixed 🔧

1. **Port Conflicts**: Changed from 8080→5173 (frontend) and 8001→5174 (backend)
2. **Hard-coded OneDrive Path**: Removed; now uses `RESEARCH_CORPUS_PATHS` env variable
3. **Single Corpus Path**: Now supports multiple directories via comma-separated list
4. **Backend .env Security**: Added to `.gitignore` to prevent accidental commits
5. **Configuration**: Cleaned up `.env.example` with better documentation
6. **Claude Model Configuration**: Set to `claude-3-5-sonnet-20241022` (configurable via `.env`)
7. **Custom Prompt Mode**: Added "Advanced: Use custom prompt" checkbox to bypass investment analyst system prompt for freeform queries

### What's Deferred (Stage 2) 🔄

- **RAG Implementation**: Document loading, indexing, and retrieval
- **ChromaDB Integration**: Vector store for semantic search
- **PDF/DOCX Parsing**: Extract text from research documents
- **Embedding Generation**: Sentence transformers for semantic similarity
- **Context Injection**: Add relevant research excerpts to prompts

---

## Technology Stack

### Frontend

| Technology | Version | Purpose |
|------------|---------|---------|
| **React** | 18.3.1 | UI library |
| **TypeScript** | 5.8.3 | Type safety |
| **Vite** | 5.4.19 | Build tool (faster than webpack) |
| **Tailwind CSS** | 3.4.17 | Styling framework |
| **shadcn/ui** | latest | UI component library (Radix UI + Tailwind) |
| **Lucide React** | 0.462.0 | Icon library |
| **React Router** | 6.30.1 | Routing (minimal usage) |

**Development Server**: Vite dev server on port `5173`

### Backend

| Technology | Version | Purpose |
|------------|---------|---------|
| **Python** | 3.7+ | Runtime |
| **FastAPI** | 0.109.0+ | Web framework |
| **Uvicorn** | 0.27.0+ | ASGI server |
| **Pydantic** | 2.5.0+ | Data validation |
| **Anthropic SDK** | 0.39.0+ | Claude API client |
| **httpx** | 0.27.0+ | Async HTTP for Ollama |
| **python-dotenv** | 1.0.0+ | Environment variables |

**Development Server**: Uvicorn on port `5174`

### LLM Providers

**Cloud** (Anthropic Claude):
- `claude-3-5-sonnet-20241022` - Claude 3.5 Sonnet (configured and ready)

**Local** (Ollama):
- `llama3.1:8b` - Good quality, moderate speed (4.7GB) ✅ Available
- `llama3.1:70b` - Best quality, slow on CPU (40GB+) ✅ Available
- `llama3-8b-finance-rag-q4` - Finance-tuned, Q4 quantization (4.9GB) ✅ Available
- `llama3-8b-finance-rag-q6` - Finance-tuned, Q6 quantization (6.2GB) ✅ Available
- `phi3:medium` - Faster, lower quality (3.8GB) ✅ Available

**Note**: The exact Claude model IDs may vary based on API access. The current configuration uses `claude-3-5-sonnet-20241022`. If you encounter model errors, check the [Anthropic documentation](https://docs.anthropic.com/en/docs/about-claude/models) for the latest model IDs.

---

## Configuration Guide

### Environment Setup

#### 1. Backend Configuration

**File**: `backend/.env`

```bash
# ===================
# CLOUD LLM (Anthropic Claude)
# ===================
ANTHROPIC_API_KEY=sk-ant-api03-xxx...  # Get from https://console.anthropic.com/

# Optional overrides (defaults work well)
# DEFAULT_MODEL=claude-3-5-sonnet-20241022
# MAX_TOKENS=1024
# TEMPERATURE=0.3

# ===================
# LOCAL LLM (Ollama)
# ===================
# Ollama server URL (default works for local install)
# OLLAMA_BASE_URL=http://localhost:11434

# Which Ollama model to use (must be pulled first: ollama pull llama3.1:8b)
OLLAMA_MODEL=llama3.1:8b

# ===================
# STAGE 2: RAG
# ===================
# Comma-separated list of research directories
# Windows example:
RESEARCH_CORPUS_PATHS=C:\Users\YourName\Research\Folder1,C:\Users\YourName\Research\Folder2

# Linux/Mac example:
# RESEARCH_CORPUS_PATHS=/home/user/research/folder1,/home/user/research/folder2

# ===================
# SERVER
# ===================
HOST=0.0.0.0
PORT=5174

# CORS Origins (frontend URLs allowed to call this API)
CORS_ORIGINS=http://localhost:5173,http://localhost:3000
```

#### 2. Frontend Configuration

**File**: `vite.config.ts`

Frontend port is set to `5173` (Vite default). If needed, change:

```typescript
export default defineConfig(({ mode }) => ({
  server: {
    host: "::",
    port: 5173,  // Change this if needed
  },
  // ...
}));
```

**File**: `src/lib/api.ts`

Backend API URL is hardcoded:

```typescript
const API_BASE = 'http://localhost:5174';  // Must match backend PORT
```

#### 3. Ollama Setup (for local models)

If you want to use local models:

```bash
# 1. Install Ollama
# Windows/Mac: Download from https://ollama.ai/download
# Linux: curl https://ollama.ai/install.sh | sh

# 2. Pull models (this downloads them)
ollama pull llama3.1:8b     # 4.7GB - recommended for development
ollama pull llama3.1:70b    # 40GB+ - requires GPU or lots of RAM
ollama pull phi3:medium     # Smaller, faster alternative

# 3. Verify Ollama is running
curl http://localhost:11434/api/tags

# 4. Set OLLAMA_MODEL in backend/.env
OLLAMA_MODEL=llama3.1:8b
```

#### 4. Local Models Registry

**File**: `backend/config.py`

The `AVAILABLE_LOCAL_MODELS` constant defines the single source of truth for local Ollama models exposed to the frontend. Only models listed here will appear in the `/models` API endpoint and frontend dropdown.

**Current registered models**:
- `llama3.1:8b` - Llama 3.1 8B (General) - Recommended for general use
- `llama3.1:70b` - Llama 3.1 70B (High Quality) - Best quality, slow on CPU
- `llama3-8b-finance-rag-q4` - Llama 3 8B Finance RAG (Q4) - Finance-tuned
- `llama3-8b-finance-rag-q6` - Llama 3 8B Finance RAG (Q6) - Finance-tuned, higher quality
- `phi3:medium` - Phi-3 Medium (Fast) - Fastest option

**Adding new models**:
1. Edit `AVAILABLE_LOCAL_MODELS` in `backend/config.py`
2. Pull the model in Ollama: `ollama pull <model-name>`
3. Restart the backend

The `/models` endpoint will only return models that are both:
- Listed in `AVAILABLE_LOCAL_MODELS`, AND
- Actually pulled and available in Ollama

This ensures the frontend always shows accurate, available models without exposing all Ollama models indiscriminately.

---

## API Documentation

### Base URL

```
http://localhost:5174
```

### Endpoints

#### 1. POST `/explain-investment`

Generate an investment explanation.

**Request**:
```json
{
  "description": "European bank ETF focused on large-cap core holdings benefiting from higher rates and capital returns.",
  "tags": "Banks, Europe, Financials, Core",
  "model_source": "cloud",
  "model": "claude-3-5-sonnet-20241022",
  "temperature": 0.3,
  "bullet_count": 5,
  "corpus_paths": []  // Optional, for Stage 2 RAG
}
```

**Response**:
```json
{
  "explanation": "• European banks benefit from rising interest rates through improved net interest margins, particularly large-cap institutions with diversified revenue streams.\n\n• The sector has undergone significant balance sheet repair since 2008, with stronger capital ratios and reduced non-performing loans making it more resilient.\n\n• Higher policy rates in the Eurozone support profitability, while many banks are returning capital to shareholders through buybacks and dividends.\n\n• Core large-cap banks offer defensive characteristics with steady earnings and lower volatility compared to smaller regional institutions.\n\n• Key risks include potential economic slowdown in Europe and regulatory changes that could impact profitability or capital requirements.",
  "model": "claude-3-5-sonnet-20241022",
  "generation_time_ms": 2341,
  "tokens_used": 187
}
```

**Field Descriptions**:

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `description` | string | ✅ | Investment description (1+ chars) |
| `tags` | string | ❌ | Comma-separated tags (e.g., "Banks, Europe") |
| `model_source` | `"cloud"` \| `"local"` | ❌ | Which LLM to use (default: `"cloud"`) |
| `model` | string | ❌ | Specific model override |
| `temperature` | number | ❌ | 0.0-1.0, lower = more deterministic (default: 0.3) |
| `bullet_count` | number | ❌ | 1-10 bullet points (default: 5) |
| `corpus_paths` | string[] | ❌ | For Stage 2 RAG |

**Error Responses**:

- **400 Bad Request**: Invalid input (e.g., empty description)
- **502 Bad Gateway**: LLM API error
- **503 Service Unavailable**: LLM not available (missing API key, Ollama not running)

#### 2. GET `/models`

List available models.

**Response**:
```json
{
  "models": [
    {
      "id": "claude-3-5-sonnet-20241022",
      "name": "Claude 3.5 Sonnet",
      "source": "cloud",
      "size": null
    },
    {
      "id": "llama3.1:70b",
      "name": "llama3.1:70b",
      "source": "local",
      "size": "39.6GB"
    },
    {
      "id": "llama3.1:8b",
      "name": "llama3.1:8b",
      "source": "local",
      "size": "4.6GB"
    },
    {
      "id": "phi3:mini",
      "name": "phi3:mini",
      "source": "local",
      "size": "2.0GB"
    }
  ]
}
```

**Notes**:
- Cloud model is configured in [backend/config.py](backend/config.py) (currently `claude-3-5-sonnet-20241022`)
- Local models are dynamically fetched from Ollama (`/api/tags`)
- If Ollama is not running, only cloud models are returned

#### 3. GET `/health`

Check backend health and LLM availability.

**Response**:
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

**Field Descriptions**:

| Field | Type | Description |
|-------|------|-------------|
| `status` | string | Always "healthy" if API is responding |
| `cloud_llm_available` | boolean | True if `ANTHROPIC_API_KEY` is set |
| `local_llm_available` | boolean | True if Ollama is running and model is available |
| `local_llm_model` | string \| null | Configured Ollama model |
| `local_llm_status` | string \| null | "ready", "ollama not running", or error message |
| `retrieval_available` | boolean | Stage 2 RAG (always false currently) |

### Example curl Commands

```bash
# Test health
curl http://localhost:5174/health

# List models
curl http://localhost:5174/models

# Generate explanation with Claude
curl -X POST http://localhost:5174/explain-investment \
  -H "Content-Type: application/json" \
  -d '{
    "description": "Semiconductor ETF",
    "tags": "Technology, Growth",
    "model_source": "cloud",
    "temperature": 0.3,
    "bullet_count": 3
  }'

# Generate explanation with Ollama
curl -X POST http://localhost:5174/explain-investment \
  -H "Content-Type: application/json" \
  -d '{
    "description": "Gold mining stocks",
    "tags": "Commodities, Precious Metals",
    "model_source": "local",
    "model": "llama3.1:8b",
    "temperature": 0.5,
    "bullet_count": 5
  }'
```

---

## Custom Prompt Mode

The application supports two distinct modes of operation:

### Standard Mode (Default)

**How it works**:
- Uses a hardwired investment analyst system prompt
- Constrains the LLM to act as an investment analyst
- Generates exactly N bullet points (3 or 5)
- Follows a specific format: "explaining why this investment makes sense"
- Adds tags and context chunks to the prompt structure

**Example prompt structure**:
```
System: You are an expert investment analyst... [full system prompt]
User:
**Investment to explain:**
European bank ETF focused on large-cap...

**Relevant tags:** Banks, Europe

Please generate exactly 5 bullet points explaining why this investment makes sense...
```

**Best for**:
- Investment explanations
- Client-friendly content
- Consistent formatting
- Structured outputs

### Custom Prompt Mode

**How it works**:
- **NO system prompt** - bypasses the investment analyst constraints
- Uses the "Investment description" field as a **raw LLM prompt**
- Allows freeform queries and instructions
- Bullet count and tags are ignored
- Context chunks (RAG) are still added if available

**Example prompt structure**:
```
[No system prompt]
User: What is 2+2? Answer with only the number.
```

Or with RAG context:
```
User:
**Research Context:**
[Retrieved document chunks...]

---

Analyze all documents and list directional trade ideas, prioritizing most recent documents.
```

**How to enable**:
1. Click "Advanced options" to expand the panel
2. Check the "Advanced: Use custom prompt" checkbox
3. Enter your custom instructions in the "Investment description" field
4. The "Number of bullet points" control becomes disabled

**Best for**:
- Freeform prompting (e.g., "list trade ideas")
- Document analysis tasks
- Custom research queries
- Exploratory analysis
- When you need full control over the prompt

**Important notes**:
- This bypasses ALL constraints - the model will respond naturally
- With RAG (Stage 2), you can combine custom prompts with research context
- Useful for queries like:
  - "Analyze all documents and summarize consensus views"
  - "List the top 3 trade ideas mentioned in the research"
  - "What are the key risks discussed across all reports?"

---

## LLM Selection Guide

### When to Use Claude 3.5 Sonnet (Cloud)

**Best for**: Production use, client-facing content

**Pros**:
- ✅ Fastest inference (~2-5 seconds)
- ✅ Highest quality outputs
- ✅ Best instruction following
- ✅ Largest context window (200K tokens)
- ✅ Consistent formatting (always follows bullet format)

**Cons**:
- ❌ Costs money (~$0.01-0.05 per explanation)
- ❌ Requires internet connection
- ❌ Requires API key
- ❌ Usage tracked by Anthropic

**Use Cases**:
- Generating final client-ready content
- When quality matters more than cost
- Production deployments
- When you need fast responses

**Cost Estimate**: ~$3-15 per 1000 explanations (depending on length)

---

### When to Use Claude Sonnet 4 (Cloud)

**Best for**: Highest quality, latest model

**Pros**:
- ✅ Latest Claude model (January 2025)
- ✅ Potentially better reasoning
- ✅ All benefits of Claude 3.5 Sonnet

**Cons**:
- ❌ May be more expensive
- ❌ Same cloud/internet requirements

**Use Cases**:
- When you need the absolute best quality
- Complex investment themes requiring nuanced analysis
- Testing if 3.5 Sonnet isn't meeting quality bar

---

### When to Use llama3.1:8b (Local Ollama)

**Best for**: Development, testing, cost-free usage

**Pros**:
- ✅ Completely free
- ✅ Private (no data sent to external APIs)
- ✅ No API key needed
- ✅ Works offline
- ✅ Decent quality for most use cases

**Cons**:
- ❌ Slower on CPU (30-60 seconds)
- ❌ Lower quality than Claude
- ❌ Requires 8GB+ RAM
- ❌ Less consistent formatting
- ❌ May require GPU for reasonable speed

**Use Cases**:
- Development and testing
- Internal drafts (not client-facing)
- When cost is a concern
- When privacy is critical
- Offline work

**Performance**:
- **CPU**: 30-60 seconds per explanation
- **GPU (NVIDIA)**: 5-15 seconds per explanation
- **Quality**: 70-80% of Claude quality

---

### When to Use llama3.1:70b (Local Ollama)

**Best for**: High-quality local inference (if you have the hardware)

**Pros**:
- ✅ Claude-comparable quality
- ✅ Free and private
- ✅ Best open-source model

**Cons**:
- ❌ **Very slow on CPU** (2-5 minutes)
- ❌ Requires 40GB+ RAM (or high-end GPU)
- ❌ 40GB download size
- ❌ Not practical for most development machines

**Use Cases**:
- When you need quality but want to stay local
- If you have a workstation with 64GB+ RAM or high-end GPU
- Research/experimentation

**Performance**:
- **CPU (64GB RAM)**: 2-5 minutes per explanation
- **GPU (NVIDIA A100)**: 10-20 seconds
- **Quality**: 85-95% of Claude quality

---

### When to Use phi3:medium (Local Ollama)

**Best for**: Fast local inference on lower-end hardware

**Pros**:
- ✅ Faster than llama3.1 models
- ✅ Smaller memory footprint (~7GB)
- ✅ Free and private
- ✅ Works on laptops

**Cons**:
- ❌ Lower quality than llama3.1:70b or Claude
- ❌ Still slower than cloud APIs
- ❌ May struggle with complex instructions

**Use Cases**:
- Quick drafts on resource-constrained machines
- When llama3.1:8b is too slow
- Lightweight development testing

**Performance**:
- **CPU**: 15-30 seconds per explanation
- **Quality**: 60-70% of Claude quality

---

### Recommendation Matrix

| Use Case | Recommended Model | Rationale |
|----------|-------------------|-----------|
| **Client-facing content** | Claude 3.5 Sonnet | Quality + speed |
| **Development/testing** | llama3.1:8b | Free + decent quality |
| **Cost-sensitive production** | llama3.1:8b + GPU | Free + fast |
| **Maximum quality** | Claude Sonnet 4 | Latest model |
| **Offline/private** | llama3.1:70b | Best local quality |
| **Low-end hardware** | phi3:medium | Fastest local option |

---

## Development Workflow

### Initial Setup

```bash
# 1. Clone the repository
git clone <repo-url>
cd investment-insight-generator

# 2. Frontend setup
npm install

# 3. Backend setup
cd backend
python -m venv venv
source venv/bin/activate  # Windows: venv\Scripts\activate
pip install -r requirements.txt

# 4. Configure environment
cp .env.example .env
# Edit .env and add your ANTHROPIC_API_KEY

# 5. (Optional) Set up Ollama for local models
# Install from https://ollama.ai/download
ollama pull llama3.1:8b
```

### Running the Development Servers

**Option 1: Using startup script (Windows - easiest)**

```bash
# Terminal 1: Backend
.\start_backend.bat

# Terminal 2: Frontend
npm run dev
```

**Option 2: Manual startup (cross-platform)**

```bash
# Terminal 1: Backend
# IMPORTANT: Run from project root, not from backend/ directory
cd C:\Users\FlorianKockler\Documents\GitHub\investment-insight-generator
source backend/venv/bin/activate  # Windows: backend\venv\Scripts\activate
python -m backend.main

# Terminal 2: Frontend
npm run dev
```

**Option 3: Direct uvicorn (always specify port)**

```bash
# Terminal 1: Backend
cd C:\Users\FlorianKockler\Documents\GitHub\investment-insight-generator
source backend/venv/bin/activate  # Windows: backend\venv\Scripts\activate
uvicorn backend.main:app --reload --host 0.0.0.0 --port 5174

# Terminal 2: Frontend
npm run dev
```

**IMPORTANT PORT NOTES**:
- Backend MUST run on port **5174** (configured in `backend/.env`)
- Frontend runs on port **5173** (Vite default)
- If you run uvicorn without specifying `--port 5174`, it may default to port 8000
- Always run from the **project root directory** to avoid import errors

### Accessing the Application

- **Frontend**: http://localhost:5173
- **Backend API**: http://localhost:5174
- **API Docs**: http://localhost:5174/docs (Swagger UI)

### Testing the Application

1. **Open browser** to http://localhost:5173
2. **Enter description**: "European semiconductor ETF"
3. **Add tags** (optional): "Technology, Europe, Semiconductors"
4. **Select model source**: Cloud or Local
5. **Choose model**: claude-3-5-sonnet-20241022 or llama3.1:8b
6. **Adjust settings**:
   - Temperature: 0.3 (more focused) to 1.0 (more creative)
   - Bullet count: 3 or 5
7. **Click "Generate"**
8. **Verify**:
   - Loading state appears
   - Elapsed time counter works
   - Explanation appears with bullets
   - Model name and generation time shown
   - Copy button works

### Common Issues & Troubleshooting

#### Issue: Port already in use

```bash
# Find process using port
# Windows:
netstat -ano | findstr :5174
taskkill /PID <process_id> /F

# Linux/Mac:
lsof -i :5174
kill -9 <process_id>
```

#### Issue: Anthropic API key not working

```bash
# Verify key is set
cd backend
cat .env | grep ANTHROPIC_API_KEY

# Test key manually
curl https://api.anthropic.com/v1/messages \
  -H "x-api-key: your-key-here" \
  -H "anthropic-version: 2023-06-01" \
  -H "content-type: application/json" \
  -d '{
    "model": "claude-3-5-sonnet-20241022",
    "max_tokens": 100,
    "messages": [{"role": "user", "content": "Hello"}]
  }'
```

#### Issue: Ollama not working

```bash
# Check if Ollama is running
curl http://localhost:11434/api/tags

# Start Ollama (if not running)
ollama serve

# Verify model is pulled
ollama list

# Pull model if missing
ollama pull llama3.1:8b
```

#### Issue: CORS errors in browser

Check `backend/.env`:
```bash
CORS_ORIGINS=http://localhost:5173,http://localhost:3000
```

Ensure frontend URL is in the list.

#### Issue: Backend changes not reflecting

```bash
# Ensure --reload flag is set
uvicorn backend.main:app --reload --port 5174

# Or restart backend server
# Ctrl+C, then re-run
```

#### Issue: Backend starts on wrong port (8000 instead of 5174)

**Cause**: Running uvicorn without explicit `--port` flag defaults to 8000

**Solution**:
```bash
# Always specify port 5174 explicitly:
cd C:\Users\FlorianKockler\Documents\GitHub\investment-insight-generator
uvicorn backend.main:app --reload --host 0.0.0.0 --port 5174

# Or use the startup script (Windows):
.\start_backend.bat

# Or use Python module mode (respects .env PORT setting):
python -m backend.main
```

#### Issue: ModuleNotFoundError: No module named 'backend'

**Cause**: Running from wrong directory. The code uses `from backend.config import settings` which expects `backend` to be a package in the current directory.

**Solution**:
```bash
# WRONG (from backend/ directory):
cd backend
python main.py  # ❌ Error!

# CORRECT (from project root):
cd C:\Users\FlorianKockler\Documents\GitHub\investment-insight-generator
python -m backend.main  # ✅ Works!
```

---

## Deployment

**Note**: This app is designed for **local use only**. It runs on localhost and is not configured for production deployment.

### If deploying to production (future):

1. **Environment Variables**:
   - Use proper secrets management (not `.env` files)
   - Set `ANTHROPIC_API_KEY` securely
   - Configure `CORS_ORIGINS` for production domain

2. **Ports**:
   - Frontend: Serve static build via nginx/Apache
   - Backend: Run behind reverse proxy (nginx + uvicorn)

3. **Security**:
   - Enable HTTPS
   - Implement authentication (OAuth, JWT)
   - Rate limiting for API endpoints
   - Input validation and sanitization

4. **Docker** (example):
   ```dockerfile
   # Dockerfile for backend
   FROM python:3.11-slim
   WORKDIR /app
   COPY backend/requirements.txt .
   RUN pip install -r requirements.txt
   COPY backend .
   CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "5174"]
   ```

---

## Future Roadmap

### Stage 2: RAG Implementation (Priority 1)

**Goal**: Enhance explanations with relevant excerpts from internal research documents.

**Components to implement**:

1. **Document Loader** (`backend/indexing/document_loader.py`):
   - Recursively scan `RESEARCH_CORPUS_PATHS` directories
   - Extract text from .txt, .pdf, .docx files
   - Maintain source metadata (file path, page number)

2. **Text Chunker** (`backend/indexing/chunker.py`):
   - Split documents into 800-character chunks with 100-char overlap
   - Paragraph-aware splitting
   - Preserve context boundaries

3. **Vector Store** (`backend/retrieval/vector_store.py`):
   - ChromaDB for vector storage
   - Sentence transformers for embeddings
   - Cosine similarity search

4. **Retriever** (`backend/retrieval/retriever.py`):
   - Query enhancement with tags
   - Top-K retrieval (default: 5 chunks)
   - Source deduplication
   - Context length management (4000 chars max)

5. **Integration**:
   - Index documents on backend startup
   - Retrieve relevant chunks for each query
   - Inject context into LLM prompts
   - Cite sources in explanations

**Estimated Effort**: 1-2 weeks

---

### Other Planned Features (Priority 2)

1. **Result History/Caching**:
   - Save previous explanations
   - Quick re-access without re-generation
   - Export to CSV/PDF

2. **Batch Processing**:
   - Upload CSV of investments
   - Generate explanations for all
   - Download results as Excel/CSV

3. **Export Functionality**:
   - PDF export with formatting
   - PowerPoint slide generation
   - Email integration

4. **OpenAI Integration**:
   - Add GPT-4 as alternative cloud provider
   - Compare Claude vs GPT-4 quality

5. **Automated Testing**:
   - pytest for backend
   - React Testing Library for frontend
   - E2E tests with Playwright

6. **Docker Deployment**:
   - docker-compose for easy setup
   - Pre-configured with Ollama

---

## Changelog

### 2025-12-04 (Current)

✅ **Fixed**:
- Changed frontend port from 8080 to 5173
- Changed backend port from 8001 to 5174
- Removed hard-coded OneDrive path from config
- Converted `RESEARCH_CORPUS_PATH` to `RESEARCH_CORPUS_PATHS` (multi-directory support)
- Added `.env` to `.gitignore`
- Updated `.env.example` with better documentation
- Created comprehensive architecture documentation (this file)
- Configured Claude model to `claude-3-5-sonnet-20241022`
- Added Anthropic API key to `.env` (user-provided)

✅ **New Features**:
- **Custom Prompt Mode**: Added "Advanced: Use custom prompt" checkbox to bypass investment analyst system prompt
  - Enables freeform queries like "analyze documents and list trade ideas"
  - Supports both cloud and local LLMs
  - Works with RAG context (Stage 2)
  - See "Custom Prompt Mode" section for details

✅ **Improved**:
- Better CORS configuration
- Cleaner environment variable structure
- Ready for Stage 2 RAG implementation
- Both Cloud (Claude) and Local (Ollama) LLMs fully operational
- Enhanced flexibility with dual-mode operation (standard vs custom prompts)

📋 **Pending**:
- RAG implementation (Stage 2)
- Automated tests
- Docker setup

🎯 **Current Status**:
- **Frontend**: Running on http://localhost:5173
- **Backend**: Running on http://localhost:5174
- **Cloud LLM**: ✅ Ready (claude-3-5-sonnet-20241022)
- **Local LLM**: ✅ Ready (llama3.1:8b, llama3.1:70b, phi3:mini available)

---

## Stage 2: RAG Implementation (COMPLETED)

**Status**: ✅ Production-ready

### Features

The RAG (Retrieval-Augmented Generation) system provides context-aware investment insights by searching indexed research documents and generating answers backed by cited sources.

**Core Capabilities**:
- ✅ **Local-first architecture**: ChromaDB + Sentence Transformers (no cloud dependencies)
- ✅ **Multi-format document support**: PDF, MSG (Bloomberg emails), TXT, MD, CSV, XLSX, DOCX
- ✅ **Bloomberg email parsing**: Extracts subject, sender, timestamp, body, and Topics list
- ✅ **Hybrid search**: 70% semantic relevance + 30% recency weighting
- ✅ **Inline citations**: Format `[filename, date, title]` appears after each source reference
- ✅ **Dedicated RAG UI**: Full query interface at `/rag` route

### Architecture

**Indexing Pipeline**:
```
DocumentLoader → EmailParser → TextChunker → EmbeddingService → ChromaDB
```

1. **DocumentLoader**: Recursively scans directories, delegates to format-specific parsers
2. **EmailParser**: Extracts Bloomberg Topics from .msg files using regex patterns
3. **TextChunker**: Splits documents into 800-char chunks with 100-char overlap using NLTK
4. **EmbeddingService**: Generates 384-dimensional vectors using `all-MiniLM-L6-v2`
5. **ChromaDB**: Stores chunks with embeddings and metadata (topics, dates, filenames)

**Retrieval Pipeline**:
```
RAGRetriever → Hybrid Scoring → Context Formatting → LLM Generation
```

1. **Semantic Search**: Query embedding compared to chunk embeddings (cosine similarity)
2. **Recency Scoring**: `1.0 - (days_old / 365)` with 1-year decay
3. **Hybrid Scoring**: `0.7 * semantic + 0.3 * recency`
4. **Deduplication**: Keep highest-scoring chunk per source document
5. **Context Formatting**: Structured format with source headers and metadata
6. **LLM Generation**: LocalLLMClient generates answer using retrieved context

**API Endpoints**:
- `POST /api/rag/index` - Trigger document indexing with optional embedding model override
- `POST /api/rag/query` - Query indexed corpus and generate answer
- `GET /api/rag/status` - Get system status (chunks indexed, model info, mismatch detection)
- `GET /api/rag/index-status` - Get real-time indexing progress (for polling during indexing)
- `GET /api/rag/embedding-models` - List available embedding models from registry

### Usage

#### 1. Index Documents

**Via API**:
```bash
curl -X POST http://localhost:5174/api/rag/index \
  -H "Content-Type: application/json" \
  -d '{"paths": ["C:\\Users\\YourName\\Research\\Reports"]}'
```

**With Custom Embedding Model**:
```bash
curl -X POST http://localhost:5174/api/rag/index \
  -H "Content-Type: application/json" \
  -d '{
    "paths": ["C:\\Users\\YourName\\Research\\Reports"],
    "embedding_model": "sentence-transformers/all-mpnet-base-v2"
  }'
```

**Request Parameters**:
- `paths` (optional): List of directory paths to index. If omitted, uses `RESEARCH_CORPUS_PATHS` from `.env`.
- `embedding_model` (optional): Embedding model ID from the registry (see `/api/rag/embedding-models`). If omitted, uses `EMBEDDING_MODEL` from `.env`.

**Response**:
```json
{
  "status": "success",
  "documents_processed": 42,
  "chunks_created": 856,
  "time_elapsed_seconds": 125.4
}
```

**Note**: If you specify an `embedding_model` that is not in `AVAILABLE_EMBEDDING_MODELS`, you'll receive a 400 error with the list of valid model IDs.

**Via UI**:

Navigate to **http://localhost:5173/rag/indexing** to access the Indexing Control Panel:

1. **View Configuration**: See configured corpus paths from `RESEARCH_CORPUS_PATHS` in `.env`
2. **Check Status**: View indexed chunks, documents, vector store size, embedding model
3. **Select Embedding Model**: Choose from available models in dropdown (defaults to configured model)
4. **Run Indexing**: Click "Run Indexing Now" button to trigger indexing
5. **Monitor Progress**: Real-time progress bar with phase indicators (loading/chunking/embedding/storing)
6. **Review Results**: View JSON response with documents processed, chunks created, time elapsed

**Features**:
- One-click indexing without manual curl commands
- Real-time progress tracking with automatic polling every 3 seconds
- Embedding model mismatch warnings
- Last run completion time and duration display
- Accessible via "Index Corpus" button in RAG page header

#### 2. Query via UI

Navigate to **http://localhost:5173/rag** to access the RAG query interface:

1. **Model Selection**: Choose from llama3.1:8b (recommended), llama3.1:70b, or phi3:medium
2. **Enter Query**: e.g., "What are the key risks to the dollar outlook?"
3. **Submit**: System retrieves relevant chunks and generates answer
4. **Review Results**: Answer with inline citations + expandable source cards

#### 3. Query via API

```bash
curl -X POST http://localhost:5174/api/rag/query \
  -H "Content-Type: application/json" \
  -d '{
    "query": "What are the top trade ideas for 2025?",
    "model": "llama3.1:8b",
    "tags": "Markets, Equities",
    "top_k": 10
  }'
```

**Response**:
```json
{
  "answer": "Based on research context...",
  "sources": [
    {
      "filename": "Goldman_Report.pdf",
      "date": "2025-10-15",
      "snippet": "...",
      "citation": "[Goldman_Report.pdf, 2025-10-15, Global Strategy]"
    }
  ],
  "retrieval_time_ms": 120,
  "generation_time_ms": 2340
}
```

#### 4. Check Status

```bash
curl http://localhost:5174/api/rag/status
```

**Response**:
```json
{
  "indexed_documents": 42,
  "indexed_chunks": 856,
  "embedding_model_configured": "sentence-transformers/all-MiniLM-L6-v2",
  "embedding_model_indexed": "sentence-transformers/all-MiniLM-L6-v2",
  "embedding_mismatch": false,
  "embedding_mismatch_warning": null,
  "vector_store_size_mb": 12.4
}
```

#### 5. Monitor Indexing Progress

**Real-time progress tracking during indexing**:

```bash
curl http://localhost:5174/api/rag/index-status
```

**Response (while indexing)**:
```json
{
  "in_progress": true,
  "current_document": "Goldman_Report.pdf",
  "processed_documents": 15,
  "total_documents": 42,
  "progress_percent": 45.5,
  "phase": "chunking",
  "last_run_duration_seconds": null,
  "last_run_completed_at": null
}
```

**Response (after completion)**:
```json
{
  "in_progress": false,
  "current_document": null,
  "processed_documents": 42,
  "total_documents": 42,
  "progress_percent": 100.0,
  "phase": null,
  "last_run_duration_seconds": 125.4,
  "last_run_completed_at": "2025-12-06T10:30:45.123456+00:00"
}
```

**Progress Phases**:
- `loading` (0-20%): Loading documents from disk
- `chunking` (20-40%): Splitting documents into chunks
- `embedding` (40-70%): Generating embeddings for chunks
- `storing` (70-100%): Adding chunks to vector store

**Frontend Progress UI**:
The RAG indexing page (`/rag/indexing`) automatically polls this endpoint every 3 seconds while indexing is active. It displays:
- Real-time progress bar with percentage
- Current phase badge (loading/chunking/embedding/storing)
- Current document being processed
- Document count (processed/total)
- Last run completion time and duration (when idle)

**Usage**: Poll this endpoint every 2-3 seconds during indexing to display real-time progress in the UI.

### Configuration

RAG settings in `backend/.env`:

```bash
# Directory paths for research corpus (comma-separated)
RESEARCH_CORPUS_PATHS=C:\Users\YourName\Research\Folder1,C:\Users\YourName\Research\Folder2

# ChromaDB vector store location
CHROMA_PERSIST_DIR=./chroma_data

# Embedding model (sentence-transformers)
EMBEDDING_MODEL=sentence-transformers/all-MiniLM-L6-v2
EMBEDDING_BATCH_SIZE=128

# Retrieval configuration
RAG_TOP_K=10
RELEVANCE_WEIGHT=0.7
RECENCY_WEIGHT=0.3
```

### Embedding Model Configuration

**Important**: The embedding model is critical to the RAG system's semantic search capabilities. Changing the embedding model requires re-indexing all documents.

**How It Works**:
1. During indexing, the configured `EMBEDDING_MODEL` converts document chunks into 384-dimensional vectors
2. The model name is stored in ChromaDB collection metadata as `embedding_model`
3. The `/api/rag/status` endpoint compares the configured model (`EMBEDDING_MODEL` in `.env`) with the indexed model (stored in metadata)
4. If they differ, `embedding_mismatch: true` is returned with a warning message

**Checking for Mismatch**:
```bash
curl http://localhost:5174/api/rag/status
```

**Response Example (No Mismatch)**:
```json
{
  "indexed_documents": 42,
  "indexed_chunks": 856,
  "embedding_model_configured": "sentence-transformers/all-MiniLM-L6-v2",
  "embedding_model_indexed": "sentence-transformers/all-MiniLM-L6-v2",
  "embedding_mismatch": false,
  "embedding_mismatch_warning": null,
  "vector_store_size_mb": 12.4
}
```

**Response Example (Mismatch Detected)**:
```json
{
  "indexed_documents": 42,
  "indexed_chunks": 856,
  "embedding_model_configured": "sentence-transformers/all-mpnet-base-v2",
  "embedding_model_indexed": "sentence-transformers/all-MiniLM-L6-v2",
  "embedding_mismatch": true,
  "embedding_mismatch_warning": "Re-indexing recommended due to embedding model mismatch.",
  "vector_store_size_mb": 12.4
}
```

**When to Re-Index**:
- ✅ After changing `EMBEDDING_MODEL` in `.env`
- ✅ When `embedding_mismatch: true` in status endpoint
- ✅ When switching between models with different dimensions (e.g., 384-dim → 768-dim)

#### Index Reset for Embedding Migration

**Problem**: A single Chroma collection can only store embeddings of one dimension. Switching embedding models (e.g., from MiniLM 384-dim to BGE Large 1024-dim) causes dimension mismatch errors:
```
Collection expecting embedding with dimension of 384, got 1024
```

**Solution**: Reset the vector store before re-indexing with the new model.

**Endpoint**: `POST /api/rag/reset-index`

**Purpose**: Wipe the current Chroma collection and clear indexing state when switching embedding models.

**Workflow**:
1. Update `EMBEDDING_MODEL` in `backend/.env` to the desired model (e.g., `BAAI/bge-large-en-v1.5`)
2. Call `POST /api/rag/reset-index` to clear the existing collection
3. Restart the backend to load the new embedding model
4. Run indexing again from `/rag/index` to rebuild with the new model

**Using curl**:
```bash
# Reset the index
curl -X POST http://localhost:5174/api/rag/reset-index

# Verify it's empty
curl http://localhost:5174/api/rag/status
```

**Using browser console**:
```javascript
// Reset the index
fetch('http://localhost:5174/api/rag/reset-index', { method: 'POST' })
  .then(r => r.json())
  .then(console.log);

// Expected response:
// {
//   "status": "ok",
//   "message": "RAG vector store reset; index cleared.",
//   "indexed_chunks": 0,
//   "indexed_documents": 0,
//   "embedding_model_configured": "BAAI/bge-large-en-v1.5",
//   "embedding_model_indexed": "unknown"
// }
```

**After Reset**:
- `indexed_chunks` = 0
- `indexed_documents` = 0
- `embedding_model_indexed` = "unknown"
- The Chroma collection is empty and ready for re-indexing

**Important Notes**:
- ⚠️ This permanently deletes all indexed embeddings
- ⚠️ After reset, you must re-run indexing to rebuild the collection
- ✅ The endpoint is idempotent - safe to call multiple times
- ✅ It only affects the collection contents, not the persistent directory location

**Popular Embedding Models**:
- `sentence-transformers/all-MiniLM-L6-v2` (default) - Fast, 384-dim, good general performance
- `sentence-transformers/all-mpnet-base-v2` - Higher quality, 768-dim, slower
- `sentence-transformers/multi-qa-mpnet-base-dot-v1` - Optimized for Q&A retrieval

**Embedding Model Registry**:

The backend maintains a registry of available embedding models in `backend/config.py`:

```python
AVAILABLE_EMBEDDING_MODELS = [
    {"id": "sentence-transformers/all-MiniLM-L6-v2", "name": "all-MiniLM-L6-v2 (Fast, 384d)", "dimensions": 384},
    {"id": "sentence-transformers/all-mpnet-base-v2", "name": "all-mpnet-base-v2 (Quality, 768d)", "dimensions": 768},
    {"id": "BAAI/bge-small-en-v1.5", "name": "BGE Small (Fast, 384d)", "dimensions": 384},
    {"id": "BAAI/bge-large-en-v1.5", "name": "BGE Large (Quality, 1024d)", "dimensions": 1024},
]
```

This registry is exposed via the `GET /api/rag/embedding-models` endpoint and drives the embedding model dropdown on the RAG Indexing page (`/rag/indexing`).

**Frontend Integration**:

The RAG Indexing page (`src/pages/RAGIndexingPage.tsx`) provides full dynamic embedding model control:
- **Dropdown selector**: Shows all available embedding models from the registry
- **Dynamic indexing**: Selected model is sent to backend via `IndexRequest.embedding_model` parameter
- **Status display**: Shows current configured model (`embedding_model_configured`) and model used to build index (`embedding_model_indexed`)
- **Mismatch warnings**: Displays prominent alert if models don't match, prompting re-indexing

The dropdown selection directly controls which embedding model is used for the next indexing run. The `EMBEDDING_MODEL` in `.env` serves as the default but can be overridden per run through the UI. This prevents silent retrieval degradation and gives users full control over embedding model selection without requiring backend restarts.

### Technical Details

**Module Structure**:
```
backend/rag/
├── __init__.py              # Exports RAGOrchestrator
├── config.py                # RAG constants (chunk size, weights, etc.)
├── models.py                # Dataclasses (RawDocument, Chunk, etc.)
├── document_loaders.py      # Multi-format document loading
├── email_parsing.py         # Bloomberg MSG parsing with Topics
├── chunking.py              # Text chunking with NLTK
├── embeddings.py            # Sentence transformer wrapper
├── vector_store.py          # ChromaDB wrapper
├── retrieval.py             # Hybrid search + citation formatting
├── citation_formatter.py    # Citation string generation
└── orchestrator.py          # Main RAG pipeline coordinator
```

**Frontend Components**:
```
src/components/rag/
├── RAGModelInfoBox.tsx      # Static model recommendations
├── RAGQueryPanel.tsx        # Query input + results display
└── RAGSourceList.tsx        # Source cards with copy citations

src/pages/
└── RAGPage.tsx              # Main RAG page at /rag
```

**Dependencies** (in `requirements.txt`):
- `chromadb>=0.4.22` - Vector database
- `sentence-transformers>=2.2.0` - Embedding generation
- `PyMuPDF>=1.23.0` - PDF extraction
- `extract-msg>=0.45.0` - MSG parsing
- `python-docx>=1.0.0` - DOCX support
- `openpyxl>=3.1.0` - Excel support
- `pandas>=2.0.0` - Data processing
- `nltk>=3.8.0` - Sentence tokenization (punkt, punkt_tab auto-downloaded)
- `numpy>=1.24.0` - Array operations

**NLTK Data**: The backend automatically downloads required NLTK resources (`punkt` and `punkt_tab`) on first use for sentence tokenization during chunking. If automatic download fails due to network issues or permissions, you can manually install them:

```bash
python -m nltk.downloader punkt punkt_tab
```

The backend will log the download status at startup and provide clear error messages with manual installation instructions if the automatic download fails.

### Performance Notes

- **Indexing**: ~3 seconds per document on average (depends on size and format)
- **Retrieval**: ~100-200ms for semantic search across 1000+ chunks
- **Generation**: 30-60 seconds on CPU with llama3.1:8b (varies by prompt length)
- **Vector Store**: ChromaDB persists to disk, no re-indexing needed on restart

### Troubleshooting

**Issue**: "No module named 'sentence_transformers'"
- **Solution**: Install dependencies: `cd backend && pip install -r requirements.txt`

**Issue**: "No indexed chunks found"
- **Solution**: Index documents first via POST `/api/rag/index`

**Issue**: ChromaDB errors
- **Solution**: Delete `./chroma_data` directory and re-index

**Issue**: Slow LLM generation
- **Solution**: Use smaller model (phi3:medium) or ensure Ollama has sufficient resources

---

## Stage 3: RAG Quality & UX Enhancements (COMPLETE)

Stage 3 built upon Stage 2's RAG foundation to add debugging, evaluation, and user experience improvements. All features have been successfully implemented.

### Implemented Features

#### 3.1 Quality Tuning ✅

**3.1.1 Configurable Retrieval Weights**
- Added `relevance_weight` and `recency_weight` parameters to query API
- UI sliders in RAGQueryPanel to adjust semantic vs recency weighting
- Default: 70% semantic relevance, 30% recency (sum must equal 1.0)
- Weights validated in backend with Pydantic validator

**3.1.2 Topic-Based Filtering**
- GET `/api/rag/topics` endpoint returns all unique topics from indexed documents
- `topics_filter` parameter in query request to filter by Bloomberg Topics
- Multi-select dropdown in frontend to choose topics
- ChromaDB where clause filtering for efficient topic-based retrieval

**3.1.3 Topic-Aware Relevance Boosting** ✅
- Boosts retrieval scores when query tags match document topics (beyond filtering)
- Implemented in `backend/rag/retrieval.py` (lines 96-112)
- Uses set intersection between query tags and chunk topics
- Additive boost: +0.1 per matching topic, capped at +0.3
- Applied after hybrid scoring (relevance + recency), before final sorting
- Debug logging shows boost application: "Applied topic boost of +X.X to {filename} (matching topics: {topics})"
- Ensures relevant documents rank higher when topics explicitly match query context

#### 3.2 Debugging & Evaluation ✅

**3.2.1 Debug Retrieval Endpoint**
- POST `/api/rag/debug-retrieval` - inspect retrieval without LLM call
- Returns chunks with relevance, recency, and combined scores
- Dedicated debug page at `/rag/debug` with query input and score visualization
- Fast response (~100ms) for rapid iteration on retrieval tuning

**3.2.2 Evaluate Retrieval Endpoint**
- POST `/api/rag/evaluate-retrieval` - evaluate retrieval quality against expected sources
- Calculates precision, recall, and F1 score for retrieved sources
- Useful for testing retrieval performance and tuning parameters
- Request parameters: `query`, `expected_sources` (list of filenames), `top_k` (default: 10)
- Response includes: precision, recall, F1 score, retrieved sources, missing sources, extra sources
- Implemented in `backend/rag/evaluation.py` with set-based metrics calculation

**3.2.3 Query Logging**
- `backend/rag/query_logger.py` logs all queries to `rag_queries.jsonl`
- Logs include: timestamp, query, model, sources, scores, times
- GET `/api/rag/logs` endpoint to retrieve query history
- Non-blocking: logging failures don't break queries

#### 3.3 Frontend UX ✅

**3.3.1 Show Retrieved Context Chunks**
- ContextViewer component displays exact chunks sent to LLM
- Collapsible section under answer with chunk text and scores
- Each chunk shows: filename, text, relevance/recency/combined scores, topics
- Provides transparency into RAG retrieval process

**3.3.2 Markdown Answer Formatting**
- Integrated `react-markdown` with `remark-gfm` for GitHub-flavored markdown
- LLM answers now support bold, italics, lists, code blocks
- MarkdownAnswer component with proper prose styling
- Enhanced prompt instructs LLM to use markdown formatting

#### 3.4 Cloud LLM Integration ✅

**3.4.1 OpenAI Client**
- `backend/llm/openai_client.py` implements LLMClient interface for GPT models
- Supports GPT-4o via `OPENAI_API_KEY` environment variable
- RAG query requests include `llm_source` parameter: "local", "openai", "claude"
- Radio group selector in UI to choose LLM provider
- Graceful fallback if API key not configured
- Token usage tracking for cost monitoring

### Architecture Changes

**Backend Extensions**:
```
backend/rag/
├── query_logger.py          # NEW: JSONL logging
backend/llm/
├── openai_client.py         # NEW: OpenAI GPT integration
backend/api/
└── rag_routes.py            # EXTENDED: debug endpoint, topics endpoint, logs endpoint
```

**Frontend Extensions**:
```
src/components/rag/
├── ContextViewer.tsx        # NEW: Collapsible context display
├── MarkdownAnswer.tsx       # NEW: Markdown renderer
└── RAGQueryPanel.tsx        # EXTENDED: Weight sliders, topic filter, LLM selector
src/pages/
└── RAGDebugPage.tsx         # NEW: Debug retrieval UI
```

### Usage Examples

**Adjust retrieval weights**:
```bash
curl -X POST http://localhost:5174/api/rag/query \
  -H "Content-Type: application/json" \
  -d '{
    "query": "What are dollar risks?",
    "model": "llama3.1:8b",
    "relevance_weight": 0.5,
    "recency_weight": 0.5
  }'
```

**Filter by topics**:
```bash
curl -X POST http://localhost:5174/api/rag/query \
  -H "Content-Type: application/json" \
  -d '{
    "query": "Trade ideas",
    "model": "llama3.1:8b",
    "topics_filter": ["FX", "Rates"]
  }'
```

**Debug retrieval** (no LLM call):
```bash
curl -X POST http://localhost:5174/api/rag/debug-retrieval \
  -H "Content-Type: application/json" \
  -d '{"query": "dollar weakness", "top_k": 5}'
```

**Evaluate retrieval quality**:
```bash
curl -X POST http://localhost:5174/api/rag/evaluate-retrieval \
  -H "Content-Type: application/json" \
  -d '{
    "query": "What are dollar risks?",
    "expected_sources": ["Goldman_FX_Outlook.pdf", "JPM_Dollar_Analysis.pdf"],
    "top_k": 10
  }'
```

**Use OpenAI instead of local LLM**:
```bash
curl -X POST http://localhost:5174/api/rag/query \
  -H "Content-Type: application/json" \
  -d '{
    "query": "What are dollar risks?",
    "model": "gpt-4o",
    "llm_source": "openai"
  }'
```

### Files Modified

**Backend**:
- `backend/api/rag_routes.py` - Added debug, topics, logs endpoints; extended query params
- `backend/rag/retrieval.py` - Added configurable weights, topics filtering
- `backend/rag/orchestrator.py` - Passes weights/topics, routes to correct LLM client
- `backend/rag/vector_store.py` - Topic filtering in search
- `backend/main.py` - Initialize OpenAI client
- `backend/config.py` - OpenAI API key config

**Frontend**:
- `src/components/rag/RAGQueryPanel.tsx` - Sliders, topic selector, LLM radio group
- `src/lib/api.ts` - Extended request/response types
- `src/pages/RAGPage.tsx` - State management for new features
- `src/App.tsx` - Added /rag/debug route

**New Files**:
- `backend/llm/openai_client.py`
- `backend/rag/query_logger.py`
- `backend/rag/evaluation.py`
- `src/components/rag/ContextViewer.tsx`
- `src/components/rag/MarkdownAnswer.tsx`
- `src/pages/RAGDebugPage.tsx`

### Testing Validation

All acceptance criteria met:
- ✅ Weight sliders adjust retrieval behavior
- ✅ Topic filtering returns only relevant documents
- ✅ Debug endpoint shows scores without LLM call
- ✅ Context viewer displays exact chunks sent to LLM
- ✅ Markdown formatting renders correctly (lists, bold, code)
- ✅ Query logging writes to JSONL without blocking
- ✅ OpenAI integration works with API key configured
- ✅ All Stage 2 features remain functional

---

## Stage 4: Query History System (COMPLETE)

**Status**: ✅ Production-ready
**Goal**: Provide analysts with full visibility into past RAG queries for debugging, evaluation, and workflow optimization.

### Overview

Stage 4 implements a comprehensive query logging and history system that captures every RAG query with complete context, retrieval details, and performance metrics. This enables analysts to review past queries, compare retrieval strategies, and identify patterns in answer quality.

### Features

**Core Capabilities**:
- ✅ **Comprehensive query logging**: Every RAG query logged to `rag_queries.jsonl` with full context
- ✅ **Interactive history table**: Sortable table showing recent queries with key metadata
- ✅ **Detailed query viewer**: Side drawer displaying complete query details, context chunks, and performance metrics
- ✅ **Non-blocking logging**: Asynchronous logging ensures query performance is not impacted
- ✅ **Pagination support**: Efficient loading of large query histories
- ✅ **Copy functionality**: One-click copy of query details for debugging

### Architecture

**Logging Pipeline**:
```
RAG Query → Orchestrator → QueryLogger → rag_queries.jsonl (append-only JSONL)
```

**Query Log Entry Structure**:
Each entry in `rag_queries.jsonl` contains:
- Timestamp (ISO 8601 format)
- Query text and tags
- Model configuration (LLM source, model name, embedding model)
- Retrieved chunks with scores (relevance, recency, combined)
- Generated answer
- Performance metrics (retrieval time, generation time, total time)
- Error details (if query failed)

**Frontend Components**:
```
RAGPage → Query History Tab → QueryLedgerTable → QueryDetailDrawer
```

### Components

#### QueryLedgerTable (`src/components/rag/QueryLedgerTable.tsx`)

Displays recent queries in a sortable table format.

**Features**:
- Sortable columns: Timestamp, Query, Model, LLM Source, Embedding Model, Latency, Status
- Clickable rows to view detailed query information
- Loading states and empty state handling
- Truncated query text (90 chars) with full text in detail view
- Status badges (success/error)
- Responsive design with scrollable container

**Columns**:
- **Timestamp**: ISO formatted date/time of query
- **Query**: Truncated query text (hover for full text)
- **Model**: LLM model used (e.g., "llama3.1:8b")
- **LLM Source**: Cloud provider (local/openai/claude)
- **Embedding Model**: Embedding model used for retrieval
- **Latency**: Total query time in milliseconds
- **Status**: Success (green) or Error (red) badge

#### QueryDetailDrawer (`src/components/rag/QueryDetailDrawer.tsx`)

Side drawer displaying complete query details.

**Sections**:
1. **Header**: Query timestamp and close button
2. **Query Details**: Full query text, tags, LLM source
3. **Model Configuration**: Model name, embedding model, temperature, top-k
4. **Retrieval Details**: Number of chunks retrieved, relevance/recency weights
5. **Context Chunks**: Collapsible accordion showing each chunk with:
   - Source filename and date
   - Chunk text (full)
   - Relevance, recency, and combined scores
   - Topics covered
6. **Answer**: Full generated answer with markdown formatting
7. **Performance Metrics**: Retrieval time, generation time, total time
8. **Error Details**: Error message and stack trace (if applicable)

**Features**:
- Copy-to-clipboard button for full query details
- Collapsible chunk sections (Accordion component)
- Score badges with color coding (high=green, medium=yellow, low=red)
- Markdown rendering for answer text
- Responsive Sheet component (slides in from right)

### API Endpoints

#### GET `/api/rag/logs`

Retrieve paginated query history.

**Query Parameters**:
- `limit` (optional): Number of logs to return (default: 50, max: 200)
- `offset` (optional): Number of logs to skip (default: 0)

**Response**:
```json
{
  "logs": [
    {
      "timestamp": "2025-12-07T10:30:45.123456+00:00",
      "query": "What are the key risks to the dollar outlook?",
      "model": "llama3.1:8b",
      "llm_source": "local",
      "embedding_model": "sentence-transformers/all-MiniLM-L6-v2",
      "answer": "Based on the research context...",
      "sources": [...],
      "retrieval_time_ms": 120,
      "generation_time_ms": 2340,
      "total_time_ms": 2460,
      "error": null
    },
    ...
  ],
  "total": 156,
  "limit": 50,
  "offset": 0
}
```

#### GET `/api/rag/logs/{timestamp}`

Retrieve detailed log entry for a specific query.

**Path Parameters**:
- `timestamp`: ISO 8601 timestamp of the query (URL-encoded)

**Response**:
```json
{
  "timestamp": "2025-12-07T10:30:45.123456+00:00",
  "query": "What are the key risks to the dollar outlook?",
  "tags": "FX, Markets",
  "model": "llama3.1:8b",
  "llm_source": "local",
  "embedding_model": "sentence-transformers/all-MiniLM-L6-v2",
  "temperature": 0.3,
  "top_k": 10,
  "relevance_weight": 0.7,
  "recency_weight": 0.3,
  "context_chunks": [
    {
      "filename": "Goldman_FX_Outlook.pdf",
      "date": "2025-10-15",
      "text": "The dollar faces significant headwinds...",
      "relevance_score": 0.88,
      "recency_score": 0.95,
      "combined_score": 0.91,
      "topics": ["FX", "Dollar", "Macro"]
    },
    ...
  ],
  "answer": "Based on the research context...",
  "retrieval_time_ms": 120,
  "generation_time_ms": 2340,
  "total_time_ms": 2460,
  "error": null
}
```

#### GET `/api/rag/config`

Retrieve current RAG configuration.

**Response**:
```json
{
  "corpus_paths": [
    "C:\\Users\\YourName\\Research\\Folder1",
    "C:\\Users\\YourName\\Research\\Folder2"
  ],
  "embedding_model": "sentence-transformers/all-MiniLM-L6-v2",
  "chroma_persist_dir": "./chroma_data"
}
```

### Usage

#### Via UI

1. Navigate to **http://localhost:5173/rag**
2. Click **"Query History"** tab in the RAG interface
3. Browse recent queries in the sortable table
4. Click any row to view detailed query information in the side drawer
5. Review context chunks, scores, and performance metrics
6. Copy query details to clipboard for debugging

#### Via API

**Get recent query history**:
```bash
curl "http://localhost:5174/api/rag/logs?limit=20&offset=0"
```

**Get specific query details**:
```bash
curl "http://localhost:5174/api/rag/logs/2025-12-07T10%3A30%3A45.123456%2B00%3A00"
```

**Get RAG configuration**:
```bash
curl "http://localhost:5174/api/rag/config"
```

### Implementation Details

**Backend Module**:
- `backend/rag/query_logger.py` (149 lines)
  - `log_query()`: Non-blocking async logging to JSONL
  - `read_query_logs()`: Pagination support for query history
  - `get_query_log_by_timestamp()`: Detailed log retrieval

**Frontend Components**:
- `src/components/rag/QueryLedgerTable.tsx` (185 lines)
  - Sortable table with shadcn/ui Table component
  - Click handlers for row selection
  - Loading and empty states

- `src/components/rag/QueryDetailDrawer.tsx` (312 lines)
  - Sheet component (side drawer)
  - Collapsible chunk sections with Accordion
  - Copy-to-clipboard functionality
  - Score badge components

**Integration**:
- `src/pages/RAGPage.tsx` (lines 122-156)
  - Query History tab with QueryLedgerTable
  - State management for logs and selected log
  - QueryDetailDrawer integration with open/close handlers

### Files Modified

**Backend**:
- `backend/rag/query_logger.py` - Query logging implementation
- `backend/api/rag_routes.py` - `/api/rag/logs`, `/api/rag/logs/{timestamp}`, `/api/rag/config` endpoints
- `backend/rag/orchestrator.py` - Integration with query logger

**Frontend**:
- `src/components/rag/QueryLedgerTable.tsx` - NEW: Query history table
- `src/components/rag/QueryDetailDrawer.tsx` - NEW: Query detail viewer
- `src/pages/RAGPage.tsx` - Query History tab integration
- `src/lib/api.ts` - API client functions for logs endpoints

### Performance Notes

- **Logging overhead**: <5ms per query (non-blocking async)
- **Log file growth**: ~2-5KB per query entry (depends on chunk count and answer length)
- **Pagination**: Efficiently handles 1000+ log entries with offset/limit
- **JSONL format**: Append-only, no database required, easy to parse and grep

### Troubleshooting

**Issue**: Query logs not appearing
- **Solution**: Check `rag_queries.jsonl` exists in project root; verify write permissions

**Issue**: Log file too large
- **Solution**: Archive old logs by renaming `rag_queries.jsonl` to `rag_queries_YYYY-MM-DD.jsonl` and creating new empty file

**Issue**: Slow query history loading
- **Solution**: Use pagination with smaller `limit` parameter (e.g., 20 instead of 200)

---

## Support & Contact

For questions or issues:

1. Check this documentation first
2. Review backend logs: Look for errors in terminal running `uvicorn`
3. Check browser console: Look for frontend errors
4. Test `/health` endpoint: `curl http://localhost:5174/health`
5. Verify `.env` configuration

---

## Stage 5: Production Polish + Investment Workflows (COMPLETE)

**Status**: ✅ All 6 Tasks Complete (100%)
**Goal**: Enhance the RAG system with investment-specific workflows and production polish for daily analyst use.

### Overview

Stage 5 focuses on domain-specific features that align with investment analysts' daily workflows. Rather than adding more generic RAG capabilities, this stage tailors the system to common investment analysis tasks and tightens the integration between retrieval metadata and answer quality.

### Completed Features

**✅ Task 1: "Top Trade Ideas" Workflow** (Complete)
- New `POST /api/rag/trade-ideas` endpoint extracting actionable investment recommendations from recent research
- Backend extractor module (`backend/rag/trade_ideas_extractor.py`) with LLM-powered trade idea extraction
- Frontend "Trade Ideas" tab in RAG UI (`src/components/rag/TradeIdeasPanel.tsx`)
- Configurable filters: time period (7-180 days), topics, chunk count (5-50)
- Results display 5-10 trade ideas sorted by recency with:
  - Trade label (e.g., "Long European Banks")
  - Direction badge (color-coded: green=Long, red=Short)
  - Rationale (1-3 sentences)
  - Source document and date
  - Relevance score
- Supports Local/OpenAI/Claude LLM sources
- Reuses existing RAG retrieval pipeline with high recency weighting (70%)

**✅ Task 2: "Risk Summary by Topic" Workflow** (Complete)
- New `POST /api/rag/risk-summary` endpoint generating comprehensive risk assessments for investment theses
- Backend risk summarizer module (`backend/rag/risk_summarizer.py`) with specialized LLM risk analysis
- Frontend "Risk Summary" tab in RAG UI (`src/components/rag/RiskSummaryPanel.tsx`)
- Two-input configuration: Topic/sector (e.g., "European Banks") + Investment thesis (e.g., "Long European bank equities")
- Retrieves 15 chunks (higher than normal) to capture multiple risk dimensions across documents
- LLM generates 5 key risks formatted as markdown bullets: **Risk Name**: Explanation [Source: filename]
- Orange-themed display with AlertTriangle icon emphasizing risk analysis nature
- Supports Local/OpenAI/Claude LLM sources
- Reuses existing RAG retrieval infrastructure with topic filtering

**✅ Task 3: "Metadata-Enhanced Answer Display"** (Complete)
- Extended `/api/rag/query` response to include retrieval quality metrics
- Backend exposes per-chunk scores (relevance, recency, combined) and aggregate metrics (avg relevance, avg recency, topics covered)
- Frontend displays color-coded metadata badges in main RAG query interface
- Answer header shows aggregate metrics: "Avg Relevance: 0.82 | Avg Recency: 0.91 | Topics: Banks, Europe, FX"
- Each source card displays per-chunk scores: "Score: 0.91 (rel 0.88 / rec 0.95)" with topics badges
- Improves transparency: users can see why sources were retrieved and assess answer quality
- Backward compatible: graceful degradation if metadata missing

**✅ Task 4: "Quick Clipboard Export for Client Emails"** (Complete)
- Added "Copy as Email" button in main RAG answer view (Answer card header)
- Button formats current answer plus citations into client-ready email draft and copies to clipboard
- Backend reference utility (`backend/rag/email_formatter.py`) provides template structure
- Frontend implementation mirrors template logic in TypeScript (no backend endpoint needed)
- Email format includes: professional subject line with query, greeting, answer text, research citations list, closing
- Visual feedback: button shows "Copied" with checkmark for 2 seconds after successful copy
- Streamlines client communication workflow - one-click export for professional emails

**✅ Task 5: "Recent Documents Dashboard"** (Complete)
- New route `/rag/recent` displays the 20 most recently indexed documents in a sortable table
- Backend endpoint `GET /api/rag/recent-documents` with configurable limit (default 20, max 100)
- Vector store method `get_recent_documents()` queries ChromaDB metadata, groups by document, sorts by date
- Table columns: Filename (clickable), Date (formatted), Topics (badges), Chunk Count, File Size (MB)
- Client-side sorting on all numeric/date columns with ascending/descending toggle
- Clickable filenames navigate to `/rag?doc={filename}` for document-focused queries
- Graceful handling of missing data (dates, topics, file size) with "–" placeholders
- "Recent Documents" button added to RAG page header for easy access
- Improves corpus visibility and document management for analysts

**✅ Task 6: "Bloomberg Email Subject Line Extraction"** (Complete)
- Subject lines now flow through entire RAG pipeline: ParsedEmail → RawDocument → Chunk → ChromaDB → citation formatter
- Added `subject: Optional[str] = None` field to both RawDocument and Chunk data models
- Document loader passes subject from parsed email to RawDocument (line 119 in `document_loaders.py`)
- Chunking propagates subject from RawDocument to Chunk (line 77 in `chunking.py`)
- Vector store stores subject in ChromaDB metadata (line 56), restores on retrieval (line 130)
- Citation formatter uses conditional logic: if `chunk.doc_type == "msg" and chunk.subject`, use `[{subject}, {date}, {sender}]` format
- Fallback: Non-emails or emails without subject use `[{filename}, {date}, {title}]` format
- Example citation: `[Dollar Risks in 2025, 2025-10-15, Bloomberg Research]` instead of `[dollar_risks_2025.msg, 2025-10-15, dollar_risks_2025]`
- Created comprehensive test suite (`backend/rag/test_citation_formatter.py`) with 4 test cases covering emails with/without subject, PDFs, and missing dates
- Backward compatible: gracefully handles legacy documents without subject field
- Improves citation readability and professionalism, especially for Bloomberg email research

### Key Objectives

- **Investment-Specific Workflows**: Add specialized endpoints for common analyst tasks:
  - ✅ **"Top Trade Ideas" extraction**: Automatically identify and rank actionable trade recommendations from recent research, filtered by topic and recency (COMPLETE)
  - ✅ **"Risk Summary" aggregation**: Generate comprehensive risk assessments for specific sectors or investments by analyzing multiple sources (COMPLETE)

- **Metadata-Driven Transparency**: Surface retrieval quality metrics directly in the UI: (COMPLETE)
  - ✅ Display average relevance and recency scores for each answer
  - ✅ Show which topics were covered by retrieved sources
  - ✅ Display per-source scores (relevance, recency, combined) in source cards

- **Client-Ready Output**: Add one-click export functionality: (COMPLETE)
  - ✅ "Copy as Email" button formats answers as polished, professional email drafts
  - ✅ Includes proper citations, greeting/closing, and structured formatting

- **Corpus Visibility**: Add "Recent Documents" dashboard showing: (COMPLETE)
  - ✅ Last 20 indexed documents with metadata (date, topics, chunk count)
  - ✅ Sortable table for quick corpus inspection

- **Citation Quality**: Fix Bloomberg email citations to use actual subject lines instead of filenames for better readability (COMPLETE)
  - ✅ Subject lines now flow through entire RAG pipeline (RawDocument → Chunk → ChromaDB → format_citation)
  - ✅ Citation format: `[Dollar Risks in 2025, 2025-10-15, Bloomberg Research]` for emails with subjects
  - ✅ Fallback to filename format for non-emails or legacy documents without subjects

### Scope

Stage 5 is intentionally moderate in scope (6 tasks) compared to earlier stages. It focuses on polish and domain-specific features rather than core infrastructure. Each task is designed to be implementable by GitHub Copilot with 20-40 lines of code per file.

### Expected Impact

After Stage 5 completion:
- ✅ Analysts can quickly extract trade ideas from the last 30 days of research (NOW AVAILABLE)
- ✅ Risk assessments are generated automatically by aggregating across multiple sources (NOW AVAILABLE)
- ✅ Answer quality is more transparent (users see why sources were retrieved) (NOW AVAILABLE)
- ✅ Client communication is streamlined with one-click email formatting (NOW AVAILABLE)
- ✅ Corpus management is easier with at-a-glance document visibility (NOW AVAILABLE)
- ✅ Citations are more professional and readable (especially for Bloomberg emails) (NOW AVAILABLE)

---

**End of Documentation**
