# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Home Inventory is a German-language household inventory management system with voice control. It manages items with QR codes, barcodes, and NFC tags across a 5-level hierarchical location system (building → floor → room → area → storage).

## Build & Run Commands

```bash
# Install all dependencies (frontend, backend, convex)
npm run install:all

# Start all services concurrently (recommended for development)
npm run dev

# Start services individually
npm run dev:backend   # FastAPI on :8000
npm run dev:frontend  # Vite on :5173
npm run dev:convex    # Convex sync

# Frontend
cd frontend && npm run build    # Production build (output in dist/)
cd frontend && npm run lint     # ESLint with zero warnings policy
cd frontend && npx tsc --noEmit # Type check without emitting

# Backend
cd backend && python -m py_compile app/main.py  # Syntax check

# Convex
cd convex && npx convex deploy  # Deploy to production
```

## Architecture

### Three-Tier System

```
┌─────────────────┐     ┌─────────────────┐     ┌─────────────────┐
│    Frontend     │────▶│    Backend      │────▶│     Convex      │
│  React + Vite   │     │    FastAPI      │     │  Serverless DB  │
│  TanStack Query │     │  (Python 3.10+) │     │  (Real-time)    │
└─────────────────┘     └─────────────────┘     └─────────────────┘
```

- **Frontend** (`/frontend`): React 18 + TypeScript, TanStack Query for server state, Zustand for UI state, Tailwind CSS
- **Backend** (`/backend`): FastAPI REST API, orchestrates AI services, proxies to Convex
- **Database** (`/convex`): Convex serverless DB with typed schema, queries, and mutations

### Voice Processing Flow

```
Audio → Groq (Whisper STT) → Text → Gemini (Intent Extraction) → Action → Convex
```

The `/api/voice/process` endpoint handles the complete flow:
1. Transcribes German audio via Groq Whisper
2. Loads all existing items/locations for context
3. Extracts intent + entity matching via Gemini
4. Executes the action (create, find, move, loan, return, check-in/out)

### API Client Pattern

All frontend API calls go through `frontend/src/api/client.ts` which exports typed API objects:
- `itemsApi`, `locationsApi`, `loansApi`, `checkInOutApi`, `nfcApi`, `voiceApi`, `statsApi`, `exportApi`

### Database Schema

Four main tables in `/convex/schema.ts`:
- `items` - Inventory items with QR codes, images, consumable/maintenance tracking
- `locations` - Hierarchical locations (5 types: building, floor, room, area, storage)
- `loans` - Item lending with borrower tracking and due dates
- `checkInOut` - Usage tracking (check-in/check-out history)

## Coding Conventions

### Language
- **Code & Comments**: English
- **UI Strings**: German

### API Naming
- Backend (Python): `snake_case` for parameters
- Convex (TypeScript): `camelCase` for fields
- Transform functions in routers handle the mapping (e.g., `locationId` ↔ `location_id`)

### Response Formats
```typescript
// Success
{ data: T, message?: string }

// Voice action error
{ action_executed: "error", message: "..." }
```

### Location Type Inference
The `infer_location_type()` function in `backend/app/routers/voice.py` auto-detects location types from German names (e.g., "Keller" → floor, "Regal" → storage).

## Environment Variables

**Backend** (`backend/.env`):
- `CONVEX_URL`, `CONVEX_DEPLOY_KEY` - Convex connection
- `GROQ_API_KEY` - Speech-to-text
- `GEMINI_API_KEY` - AI extraction
- `JWT_SECRET` - Auth token signing secret
- `JWT_EXP_MINUTES` - Token lifetime in minutes
- `HOST`, `PORT`, `DEBUG`

**Frontend** (`frontend/.env`):
- `VITE_API_URL` - Backend URL (default: http://localhost:8000)
- `VITE_CONVEX_URL` - Convex deployment URL

## Known Issues

- TypeScript: `ImportMeta.env` type errors (Vite types incomplete)
- `QRScanner.tsx`: Unused variables (`setIsScanning`, `error`)
- `VoiceInput.tsx`: 600+ lines, should be split into smaller components

## Open TODOs

- No test coverage (unit, integration, E2E)
- No authentication system
- Settings page not implemented (route exists but empty)
