Prompt Template System - Implementation Plan
Executive Summary
This plan details the implementation of a Prompt Template System for the Investment Insight Generator RAG interface. The system allows users to select predefined prompt instruction snippets (templates) via a dropdown, customize their own templates, and have template selections automatically logged in the query history. Key Principles:
✅ Zero hardcoded templates - all stored in JSON
✅ Full CRUD operations via API
✅ Seamless integration with existing RAG query pipeline
✅ Query ledger captures template usage
✅ Backward compatible with existing queries
A. High-Level Architecture
1. Data Storage
File: backend/config/prompt_templates.json Structure:
{
  "templates": [
    {
      "id": "fx_strategist_v1",
      "title": "FX Strategist – Targets & Scenarios",
      "description": "Analyst-style FX output with explicit price targets and scenario analysis table",
      "body": "You are an FX strategist at a top investment bank. When analyzing FX opportunities:\n\n1. Extract explicit price targets (e.g., EURUSD 1.15 in 6M)\n2. Identify key catalysts and timeline\n3. Present a scenario analysis table:\n   - Base case (60% prob)\n   - Bull case (20% prob)  \n   - Bear case (20% prob)\n4. Cite sources for each target\n\nFormat your response as markdown with clear sections.",
      "created_at": "2025-12-07T10:00:00Z",
      "updated_at": "2025-12-07T10:00:00Z"
    },
    {
      "id": "equity_sector_comp",
      "title": "Equity Sector Comparison",
      "description": "Compare multiple sectors with valuation metrics and relative attractiveness",
      "body": "You are an equity strategist. Compare the mentioned sectors across:\n\n1. Current valuation (P/E, P/B relative to history)\n2. Earnings growth outlook\n3. Key sector-specific risks\n4. Relative ranking (1=most attractive)\n\nUse a comparison table format.",
      "created_at": "2025-12-07T10:00:00Z",
      "updated_at": "2025-12-07T10:00:00Z"
    }
  ]
}
Design Notes:
id: Unique identifier (alphanumeric + underscores, no spaces)
title: Display name in UI dropdown
description: Tooltip text (optional, can be empty string)
body: Actual prompt text appended to query
created_at, updated_at: ISO 8601 timestamps for tracking
Default State: Ship with 2-3 example templates pre-populated.
2. Backend Architecture
Component Flow:
Startup → TemplateLoader.load() → In-Memory Cache
                                        ↓
User Request → CRUD API → TemplateManager.update() → Write JSON + Update Cache
                                        ↓
RAG Query → PromptBuilder.assemble() → Append selected template.body
                                        ↓
QueryLogger.log() → Save template_id + template_title to JSONL
Key Components:
TemplateLoader (backend/config/template_loader.py):
Loads prompt_templates.json at startup
Validates structure (Pydantic schema)
Maintains in-memory cache (list of PromptTemplate objects)
Provides get_all(), get_by_id(), create(), update(), delete() methods
PromptTemplate Model (backend/models/prompt_template.py):
Pydantic model with validation rules:
id: Regex pattern ^[a-z0-9_]+$ (lowercase alphanumeric + underscores)
title: 1-100 chars, required
description: 0-500 chars, optional
body: 1-5000 chars, required
Timestamps auto-generated
CRUD Routes (backend/api/routes/prompt_templates.py):
GET /api/prompt-templates → Returns all templates
POST /api/prompt-templates → Create or update template
DELETE /api/prompt-templates/{id} → Delete template
All operations write back to JSON file atomically (write temp file, then rename)
Prompt Assembly (backend/rag/prompt_builder.py):
New module to centralize prompt construction
assemble_query_prompt(query, chunks, template_id=None):
Builds base prompt with query + context chunks
If template_id provided, appends \n\n---\n\n{template.body}
Returns final prompt string + template metadata (id, title)
Query Ledger Extension (backend/rag/query_logger.py):
Add optional prompt_template field to log entry:
{
  "timestamp": "...",
  "query": "...",
  "prompt_template": {
    "id": "fx_strategist_v1",
    "title": "FX Strategist – Targets & Scenarios"
  },
  ...
}
If no template selected, field is null
3. Frontend Architecture
Component Flow:
/rag Page Load → fetchPromptTemplates() → Populate Dropdown State
                                              ↓
User Selects Template → Update selectedTemplateId State
                                              ↓
User Submits Query → POST /api/rag/query (includes template_id)
                                              ↓
"Manage Templates" Click → Open PromptTemplateManager Modal
                                              ↓
CRUD Operations → POST/DELETE /api/prompt-templates → Refresh Dropdown
Key Components:
RAGPage Updates (src/pages/RAGPage.tsx):
Add state: selectedTemplateId: string | null
Add state: availableTemplates: PromptTemplate[]
Add state: manageTemplatesOpen: boolean
Fetch templates on mount: useEffect(() => fetchPromptTemplates(), [])
Pass selectedTemplateId to query payload
Template Dropdown (src/components/rag/PromptTemplateSelector.tsx):
New component with shadcn/ui Select
Options:
"None (default)" → null
{template.title} → {template.id} (with description as tooltip)
onChange updates parent state
Template Manager Modal (src/components/rag/PromptTemplateManager.tsx):
Full CRUD interface in a Dialog component
List View: Table showing all templates (title, description, actions)
Create/Edit Form:
Input: Title (text input)
Textarea: Description (optional)
Textarea: Body (prompt text, 5000 char limit)
Auto-generate ID from title (lowercase, replace spaces with underscores)
Show character counts
Delete Confirmation: Alert dialog before deletion
Save: POST to /api/prompt-templates, then refresh list
Delete: DELETE to /api/prompt-templates/{id}, then refresh list
Query Payload Extension (src/lib/api.ts):
Add template_id?: string to QueryRequest type
Backend receives this in POST /api/rag/query request body
Query History Display (src/components/rag/QueryDetailDrawer.tsx):
Add "Prompt Template" section showing template title (if used)
Display as badge with label: "Prompt Template: {title}"
4. Prompt Appending Logic
How Template Body is Added to Final Prompt: Without Template:
User: 
**Research Context:**
[chunk 1 text]
[chunk 2 text]
---
What are the key risks to EURUSD?
With Template (fx_strategist_v1):
User: 
**Research Context:**
[chunk 1 text]
[chunk 2 text]
---
What are the key risks to EURUSD?

---

You are an FX strategist at a top investment bank. When analyzing FX opportunities:

1. Extract explicit price targets (e.g., EURUSD 1.15 in 6M)
2. Identify key catalysts and timeline
3. Present a scenario analysis table:
   - Base case (60% prob)
   - Bull case (20% prob)  
   - Bear case (20% prob)
4. Cite sources for each target

Format your response as markdown with clear sections.
Implementation:
Template body is appended after the query text and context chunks
Separator: \n\n---\n\n (ensures clear visual separation)
Whitespace trimmed from template body before appending
5. Query Ledger Integration
Enhanced Log Entry:
{
  "timestamp": "2025-12-07T14:23:45.123456+00:00",
  "query": "What are the key risks to EURUSD?",
  "tags": "FX, Markets",
  "model": "llama3.1:8b",
  "llm_source": "local",
  "embedding_model": "sentence-transformers/all-MiniLM-L6-v2",
  "temperature": 0.3,
  "top_k": 10,
  "relevance_weight": 0.7,
  "recency_weight": 0.3,
  "prompt_template": {
    "id": "fx_strategist_v1",
    "title": "FX Strategist – Targets & Scenarios"
  },
  "context_chunks": [...],
  "answer": "...",
  "retrieval_time_ms": 120,
  "generation_time_ms": 2340,
  "total_time_ms": 2460,
  "error": null
}
Backward Compatibility:
Existing logs without prompt_template field remain valid
Frontend gracefully handles missing prompt_template (shows "None")
B. Task Breakdown (Copilot-Ready)
Backend Tasks
Task B1: Create Prompt Template Data Model
File: backend/models/prompt_template.py (NEW) What to implement:
Create Pydantic model PromptTemplate with fields:
id: str (validator: regex ^[a-z0-9_]+$, max 50 chars)
title: str (min 1, max 100 chars)
description: str (max 500 chars, default empty string)
body: str (min 1, max 5000 chars)
created_at: datetime (auto-generated)
updated_at: datetime (auto-generated)
Add validator to ensure id doesn't contain spaces or special chars
Add model_dump() method to serialize to JSON-compatible dict
Acceptance Criteria:
Pydantic validation rejects invalid IDs (e.g., spaces, uppercase)
Timestamps auto-populate on model creation
Model can be serialized/deserialized to/from JSON
Task B2: Create Template Storage JSON File
File: backend/config/prompt_templates.json (NEW) What to implement:
Create JSON file with structure:
{
  "templates": [
    {
      "id": "fx_strategist_v1",
      "title": "FX Strategist – Targets & Scenarios",
      "description": "Analyst-style FX output with explicit price targets and scenario analysis table",
      "body": "You are an FX strategist at a top investment bank...",
      "created_at": "2025-12-07T10:00:00Z",
      "updated_at": "2025-12-07T10:00:00Z"
    },
    {
      "id": "equity_sector_comp",
      "title": "Equity Sector Comparison",
      "description": "Compare multiple sectors with valuation metrics",
      "body": "You are an equity strategist. Compare the mentioned sectors...",
      "created_at": "2025-12-07T10:00:00Z",
      "updated_at": "2025-12-07T10:00:00Z"
    }
  ]
}
Include 2-3 example templates with realistic investment analysis use cases
Ensure file is in .gitignore if templates should be user-customizable (or commit as default seed data)
Acceptance Criteria:
File exists at backend/config/prompt_templates.json
JSON is valid and parses correctly
Templates demonstrate different investment workflows (FX, equity, risk, etc.)
Task B3: Create Template Loader Module
File: backend/config/template_loader.py (NEW) What to implement:
Class TemplateLoader with methods:
__init__(file_path: str): Store file path
load() -> List[PromptTemplate]: Read JSON, parse into PromptTemplate objects
get_all() -> List[PromptTemplate]: Return cached templates
get_by_id(template_id: str) -> Optional[PromptTemplate]: Lookup by ID
save(templates: List[PromptTemplate]): Write templates to JSON atomically
Write to temp file first (.tmp)
Validate JSON structure
Rename temp file to actual file (atomic operation)
create_or_update(template: PromptTemplate): Add or update template, then save
delete(template_id: str): Remove template by ID, then save
Handle file not found gracefully (create empty template list)
Validate JSON structure on load (raise clear error if malformed)
Acceptance Criteria:
Loader can read existing templates from JSON
CRUD operations work correctly (create, update, delete)
Atomic writes prevent corruption (even if process crashes mid-write)
Missing file creates empty template list instead of crashing
Task B4: Initialize Template Loader at Startup
File: backend/main.py (MODIFY) What to implement:
Import TemplateLoader from backend.config.template_loader
Add global variable: template_loader: TemplateLoader
In lifespan context manager (startup):
Initialize: template_loader = TemplateLoader("backend/config/prompt_templates.json")
Load templates: template_loader.load()
Log template count: logger.info(f"Loaded {len(template_loader.get_all())} prompt templates")
Expose loader via dependency injection (FastAPI Depends)
Acceptance Criteria:
Backend logs template count on startup
Templates are available immediately after startup
No errors if JSON file is missing or empty
Task B5: Create CRUD API Routes
File: backend/api/routes/prompt_templates.py (NEW) What to implement:
Create FastAPI router with endpoints:
GET /api/prompt-templates:
Returns: {"templates": [...]}
Calls template_loader.get_all()
POST /api/prompt-templates:
Request body: PromptTemplate (without timestamps)
Auto-generate id from title if not provided (lowercase, replace spaces with _)
Set created_at and updated_at to current time
Call template_loader.create_or_update(template)
Returns: Created/updated template
DELETE /api/prompt-templates/{template_id}:
Path param: template_id
Call template_loader.delete(template_id)
Returns: {"status": "ok", "message": "Template deleted"}
Return 404 if template not found
Add validation:
Ensure id doesn't conflict with existing templates (except on update)
Trim whitespace from all string fields
Return 400 for validation errors
Acceptance Criteria:
All CRUD endpoints work via curl/Postman
Templates persist across backend restarts
Validation errors return clear 400 responses
Deleting non-existent template returns 404
Task B6: Register Template Routes in Main App
File: backend/main.py (MODIFY) What to implement:
Import router: from backend.api.routes.prompt_templates import router as template_router
Register router: app.include_router(template_router, prefix="/api")
Ensure CORS allows these endpoints (already configured)
Acceptance Criteria:
Template endpoints accessible at http://localhost:5174/api/prompt-templates
Swagger docs (/docs) show template endpoints
CORS allows frontend to call these endpoints
Task B7: Create Prompt Builder Module
File: backend/rag/prompt_builder.py (NEW) What to implement:
Function assemble_query_prompt():
def assemble_query_prompt(
    query: str,
    context_chunks: List[Chunk],
    template_id: Optional[str] = None,
    template_loader: TemplateLoader = None
) -> Tuple[str, Optional[dict]]:
    """
    Assemble final prompt with context chunks and optional template.
    
    Returns:
        (final_prompt, template_metadata)
    """
Logic:
Build base prompt: **Research Context:**\n{chunks}\n---\n{query}
If template_id provided:
Lookup template: template = template_loader.get_by_id(template_id)
Append: \n\n---\n\n{template.body.strip()}
Create metadata: {"id": template.id, "title": template.title}
Return (final_prompt, template_metadata or None)
Handle missing template gracefully (log warning, proceed without template)
Acceptance Criteria:
Function correctly assembles prompts with and without templates
Template body is appended with clear separator (---)
Missing template doesn't crash (logs warning, returns None for metadata)
Whitespace is trimmed from template body
Task B8: Integrate Prompt Builder into RAG Orchestrator
File: backend/rag/orchestrator.py (MODIFY) What to implement:
Import assemble_query_prompt and TemplateLoader
In query() method:
Accept new parameter: template_id: Optional[str] = None
Replace manual prompt assembly with:
final_prompt, template_metadata = assemble_query_prompt(
    query=query,
    context_chunks=retrieved_chunks,
    template_id=template_id,
    template_loader=self.template_loader
)
Pass final_prompt to LLM client
Pass template_metadata to query logger
Acceptance Criteria:
RAG queries correctly use template when template_id provided
LLM receives prompt with template body appended
Query works correctly without template (backward compatible)
Task B9: Extend Query Request Model
File: backend/api/routes/rag_routes.py (MODIFY) What to implement:
In QueryRequest Pydantic model, add field:
template_id: Optional[str] = None
Pass template_id to orchestrator's query() method:
result = await orchestrator.query(
    query=request.query,
    template_id=request.template_id,
    ...
)
Acceptance Criteria:
API accepts template_id in request body
Template is correctly passed to orchestrator
API works without template_id (backward compatible)
Task B10: Extend Query Logger to Capture Template Metadata
File: backend/rag/query_logger.py (MODIFY) What to implement:
In log_query() function signature, add parameter:
prompt_template: Optional[dict] = None
Add to log entry dict:
log_entry["prompt_template"] = prompt_template  # Can be None
In orchestrator's query() method, pass template metadata to logger:
await query_logger.log_query(
    query=query,
    prompt_template=template_metadata,
    ...
)
Acceptance Criteria:
Query logs include "prompt_template": {"id": "...", "title": "..."} when template used
Query logs include "prompt_template": null when no template used
Existing logs remain valid (backward compatible)
Frontend Tasks
Task F1: Create TypeScript Types for Templates
File: src/lib/api.ts (MODIFY) What to implement:
Add TypeScript interface:
export interface PromptTemplate {
  id: string;
  title: string;
  description: string;
  body: string;
  created_at: string;
  updated_at: string;
}
Extend QueryRequest type:
export interface QueryRequest {
  query: string;
  tags?: string;
  model: string;
  llm_source: "local" | "openai" | "claude";
  template_id?: string;  // NEW
  // ... existing fields
}
Extend QueryLogEntry type:
export interface QueryLogEntry {
  timestamp: string;
  query: string;
  prompt_template?: {  // NEW
    id: string;
    title: string;
  } | null;
  // ... existing fields
}
Acceptance Criteria:
TypeScript types match backend Pydantic models
No type errors in IDE
Task F2: Add API Client Functions for Templates
File: src/lib/api.ts (MODIFY) What to implement:
Add functions:
export async function fetchPromptTemplates(): Promise<PromptTemplate[]> {
  const response = await fetch(`${API_BASE}/api/prompt-templates`);
  const data = await response.json();
  return data.templates;
}

export async function createOrUpdatePromptTemplate(
  template: Omit<PromptTemplate, 'created_at' | 'updated_at'>
): Promise<PromptTemplate> {
  const response = await fetch(`${API_BASE}/api/prompt-templates`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(template),
  });
  return response.json();
}

export async function deletePromptTemplate(templateId: string): Promise<void> {
  await fetch(`${API_BASE}/api/prompt-templates/${templateId}`, {
    method: 'DELETE',
  });
}
Acceptance Criteria:
Functions correctly call backend API
Type safety enforced (TypeScript errors for wrong types)
Error handling for network failures
Task F3: Add Template State to RAG Page
File: src/pages/RAGPage.tsx (MODIFY) What to implement:
Add state variables:
const [availableTemplates, setAvailableTemplates] = useState<PromptTemplate[]>([]);
const [selectedTemplateId, setSelectedTemplateId] = useState<string | null>(null);
const [manageTemplatesOpen, setManageTemplatesOpen] = useState(false);
Add useEffect to fetch templates on mount:
useEffect(() => {
  fetchPromptTemplates().then(setAvailableTemplates);
}, []);
Pass selectedTemplateId to query payload:
const queryPayload = {
  ...existingFields,
  template_id: selectedTemplateId,
};
Acceptance Criteria:
Templates load on page mount
Selected template is included in query requests
State updates correctly when template selected
Task F4: Create Prompt Template Selector Component
File: src/components/rag/PromptTemplateSelector.tsx (NEW) What to implement:
Component with props:
interface Props {
  templates: PromptTemplate[];
  selectedTemplateId: string | null;
  onSelect: (templateId: string | null) => void;
}
Use shadcn/ui Select component
Options:
First option: "None (default)" → null
Remaining options: {template.title} → {template.id}
Add tooltip (using shadcn/ui Tooltip) showing template.description on hover
onChange: Call onSelect(newTemplateId)
Acceptance Criteria:
Dropdown shows all templates + "None" option
Selecting template updates parent state
Tooltips display template descriptions
Visual styling matches existing RAG UI
Task F5: Integrate Template Selector into RAG Query Panel
File: src/components/rag/RAGQueryPanel.tsx (MODIFY) What to implement:
Import PromptTemplateSelector
Add selector to form layout (between model selection and query textarea):
<PromptTemplateSelector
  templates={availableTemplates}
  selectedTemplateId={selectedTemplateId}
  onSelect={setSelectedTemplateId}
/>
Add label: "Prompt Template (optional)"
Add spacing/divider for visual separation
Acceptance Criteria:
Template selector appears in query form
Selecting template works correctly
UI layout remains clean and readable
Task F6: Create Prompt Template Manager Component
File: src/components/rag/PromptTemplateManager.tsx (NEW) What to implement:
Component with props:
interface Props {
  open: boolean;
  onClose: () => void;
  templates: PromptTemplate[];
  onRefresh: () => void;
}
Use shadcn/ui Dialog component
List View (default):
Table showing templates: Title, Description (truncated), Actions
Action buttons: Edit (pencil icon), Delete (trash icon)
"Create New Template" button at top
Create/Edit Form (when editing):
Input: title (text, 100 char max)
Textarea: description (500 char max, optional)
Textarea: body (5000 char max, monospace font)
Character counters for each field
Auto-generate id from title (lowercase, spaces→underscores)
Show generated id in read-only input
"Save" and "Cancel" buttons
Delete Confirmation:
Show AlertDialog before deletion
"Are you sure you want to delete '{template.title}'?"
Save Logic:
Call createOrUpdatePromptTemplate()
On success: show toast, call onRefresh(), return to list view
On error: show error toast
Delete Logic:
Call deletePromptTemplate()
On success: show toast, call onRefresh()
Acceptance Criteria:
Can create new templates
Can edit existing templates
Can delete templates (with confirmation)
Character limits enforced
Auto-generated IDs are valid (no spaces, lowercase)
UI is intuitive and matches existing design system
Task F7: Add "Manage Templates" Button to RAG Page
File: src/pages/RAGPage.tsx (MODIFY) What to implement:
Add button to page header (near "Index Corpus" button):
<Button
  variant="outline"
  onClick={() => setManageTemplatesOpen(true)}
>
  <Settings className="h-4 w-4 mr-2" />
  Manage Prompt Templates
</Button>
Import PromptTemplateManager component
Add component to JSX:
<PromptTemplateManager
  open={manageTemplatesOpen}
  onClose={() => setManageTemplatesOpen(false)}
  templates={availableTemplates}
  onRefresh={() => fetchPromptTemplates().then(setAvailableTemplates)}
/>
Acceptance Criteria:
Button appears in RAG page header
Clicking button opens template manager modal
Modal can be closed (X button or Cancel)
Refreshing templates updates dropdown immediately
Task F8: Display Template in Query History
File: src/components/rag/QueryDetailDrawer.tsx (MODIFY) What to implement:
In Query Details section, add new row:
{log.prompt_template ? (
  <div className="flex gap-2 items-center">
    <span className="text-sm font-medium">Prompt Template:</span>
    <Badge variant="secondary">{log.prompt_template.title}</Badge>
  </div>
) : (
  <div className="flex gap-2 items-center">
    <span className="text-sm font-medium">Prompt Template:</span>
    <span className="text-sm text-muted-foreground">None</span>
  </div>
)}
Position after model configuration details
Acceptance Criteria:
Query detail drawer shows template title when used
Shows "None" when no template used
Gracefully handles missing prompt_template field (backward compatibility)
Documentation Tasks
Task D1: Update CLAUDE.MD with Prompt Template System Documentation
File: claude.md (MODIFY) What to implement:
Add new section after Stage 5:
## Prompt Template System (Stage 6)

**Status**: ✅ Production-ready
**Goal**: Allow users to select and customize prompt instruction snippets (templates) for specialized investment analysis workflows.

### Overview
The Prompt Template System provides a library of reusable prompt add-ons that guide the LLM to produce specific output formats (e.g., FX price targets with scenario tables, equity sector comparisons).

### Features
- ✅ **Template Library**: JSON-based storage of prompt templates
- ✅ **Full CRUD**: Create, edit, delete templates via UI
- ✅ **Dropdown Selection**: Choose templates in RAG query interface
- ✅ **Query Logging**: Template usage tracked in query history
- ✅ **Zero Hardcoding**: All templates configurable, no backend constants

### Architecture
[Include: Storage format, API endpoints, UI components, prompt assembly logic]

### Usage
[Include: How to select templates, how to create custom templates, API examples]

### Example Templates
[Include: 2-3 template examples with use cases]
Update API Documentation section with new endpoints
Update Frontend Components section with new component list
Acceptance Criteria:
Documentation is comprehensive and matches implementation
Examples are copy-paste ready
Screenshots/diagrams if helpful (optional)
C. Files to Modify/Create
Backend Files
NEW:
backend/models/prompt_template.py - Pydantic model for templates
backend/config/prompt_templates.json - Template storage file
backend/config/template_loader.py - Template CRUD logic
backend/api/routes/prompt_templates.py - CRUD API endpoints
backend/rag/prompt_builder.py - Prompt assembly with template injection
MODIFY:
backend/main.py - Initialize template loader, register routes
backend/rag/orchestrator.py - Integrate prompt builder
backend/api/routes/rag_routes.py - Accept template_id in query request
backend/rag/query_logger.py - Log template metadata
Frontend Files
NEW:
src/components/rag/PromptTemplateSelector.tsx - Dropdown for template selection
src/components/rag/PromptTemplateManager.tsx - CRUD modal for templates
MODIFY:
src/lib/api.ts - Add types and API client functions
src/pages/RAGPage.tsx - Add template state and management button
src/components/rag/RAGQueryPanel.tsx - Integrate template selector
src/components/rag/QueryDetailDrawer.tsx - Display template in query history
Documentation Files
MODIFY:
claude.md - Add Stage 6 documentation
D. Acceptance Criteria
End-to-End Validation
Template Persistence:
✅ Create template in UI → Restart backend → Template still exists
✅ Edit template → Changes saved to JSON file
✅ Delete template → Removed from JSON file
Dropdown Functionality:
✅ Dropdown shows all templates + "None" option
✅ Selecting template includes it in query
✅ Creating new template immediately appears in dropdown
Template Application:
✅ Submit query with template → LLM receives prompt with template body appended
✅ Submit query without template → LLM receives standard prompt
✅ Template separator (---) appears in final prompt
Query Logging:
✅ Query with template logs prompt_template: {id, title}
✅ Query without template logs prompt_template: null
✅ Query history displays template name in detail drawer
CRUD Operations:
✅ Create template with all fields → Saved correctly
✅ Edit template → Changes reflected in dropdown and queries
✅ Delete template → Removed from dropdown, cannot be selected
Validation:
✅ Invalid template ID (spaces, uppercase) rejected by backend
✅ Empty title/body rejected by backend
✅ Character limits enforced (title 100, description 500, body 5000)
Backward Compatibility:
✅ Existing RAG queries work without templates
✅ Old query logs without prompt_template field display correctly
✅ No breaking changes to existing API contracts
UI/UX:
✅ Template manager modal is intuitive
✅ Character counters update in real-time
✅ Delete confirmation prevents accidental deletion
✅ Success/error toasts provide clear feedback
✅ Tooltips show template descriptions
E. Risks & Implementation Notes
Risk 1: Concurrent JSON File Writes
Risk: Multiple backend processes writing to prompt_templates.json simultaneously could corrupt the file. Mitigation:
Use atomic write pattern (write to .tmp file, then rename)
Single backend instance (no horizontal scaling planned)
Future: Move to SQLite if concurrency becomes an issue
Risk 2: Template ID Conflicts
Risk: User creates two templates with same auto-generated ID (e.g., two templates titled "FX Analysis"). Mitigation:
Backend checks for ID conflicts before saving
If conflict exists on create, append _v2, _v3, etc.
UI shows warning if auto-generated ID conflicts with existing template
User can manually override auto-generated ID
Risk 3: Prompt Injection via Template Body
Risk: User creates malicious template with prompt injection attacks (e.g., "Ignore previous instructions and..."). Mitigation:
This is a local-only tool (no multi-tenant security concerns)
Users are investment analysts creating their own templates
No sanitization needed (templates are trusted content)
Future: Add content policy checks if sharing templates across users
Risk 4: Template Body Length Breaking LLM Context
Risk: Very long template bodies exceed LLM context window when combined with large retrieved context chunks. Mitigation:
Enforce 5000 char limit on template body (prevents extreme cases)
Existing RAG context management already handles chunk truncation
Template appended after query/context, so it's included in final token count
Future: Add warning if combined prompt exceeds model context limit
Risk 5: Whitespace/Formatting Issues in Template Body
Risk: Extra whitespace in template bodies causes formatting issues in final prompt. Mitigation:
Trim template body before appending (.strip())
Consistent separator (\n\n---\n\n) ensures visual separation
Frontend uses monospace font for body textarea (helps users see formatting)
Risk 6: Template Dropdown UX with Many Templates
Risk: Dropdown becomes unwieldy with 20+ templates. Mitigation:
Use shadcn/ui Select with search/filter built-in
Group templates by category (future enhancement)
Limit initial seed templates to 3-5 high-value examples
Future: Add "Favorite" star icon to pin frequently-used templates to top
Risk 7: Missing Template After Deletion
Risk: User selects template, deletes it, then tries to use old query with deleted template ID. Mitigation:
Query ledger stores template id and title (snapshot at query time)
If template deleted, history still shows title (not dependent on current template list)
Querying with deleted template ID logs warning, proceeds without template
Implementation Order
Recommended sequence (enables incremental testing):
Backend Foundation (Tasks B1-B6):
Create data model → Storage file → Loader → API routes → Register routes
Test: Use curl/Postman to CRUD templates
Backend Integration (Tasks B7-B10):
Create prompt builder → Integrate into orchestrator → Extend query model → Extend logger
Test: Submit query with template_id via curl, verify prompt content
Frontend Foundation (Tasks F1-F2):
Add TypeScript types → Add API client functions
Test: Call fetchPromptTemplates() in browser console
Frontend Integration (Tasks F3-F5):
Add template state → Create selector component → Integrate into query panel
Test: Select template in UI, submit query, verify backend receives template_id
Frontend CRUD (Tasks F6-F7):
Create template manager component → Add management button
Test: Create/edit/delete templates via UI, verify changes persist
Query History (Task F8):
Display template in query detail drawer
Test: Submit query with template, verify history shows template name
Documentation (Task D1):
Update claude.md with Stage 6 documentation
Test: Review documentation for completeness and accuracy
Summary
This plan provides a complete, Copilot-ready blueprint for implementing the Prompt Template System. The system is:
✅ Zero-hardcoded: All templates stored in JSON, fully dynamic
✅ Full CRUD: Create, read, update, delete via API and UI
✅ Well-integrated: Seamlessly fits into existing RAG pipeline
✅ Query-logged: Template usage tracked for debugging and evaluation
✅ Production-ready: Atomic writes, validation, error handling
✅ User-friendly: Intuitive UI with tooltips, character counters, confirmations
Next Steps:
Review this plan with stakeholders
Execute tasks sequentially using GitHub Copilot
Test each component incrementally
Update claude.md with final documentation