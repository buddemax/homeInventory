# Contributing Guide

## Development Workflow

### Prerequisites

- Node.js 18+
- Python 3.10+
- npm or pnpm

### Quick Start

```bash
# Install all dependencies (frontend, backend, convex)
npm run install:all

# Start all services in development mode
npm run dev
```

### Individual Services

Start services individually if needed:

```bash
# Backend only (FastAPI on port 8000)
npm run dev:backend

# Frontend only (Vite dev server)
npm run dev:frontend

# Convex only (real-time sync)
npm run dev:convex
```

---

## Available Scripts

### Root Package (`/package.json`)

| Script | Command | Description |
|--------|---------|-------------|
| `dev` | `concurrently "npm run dev:backend" "npm run dev:frontend" "npm run dev:convex"` | Start all services concurrently |
| `dev:backend` | `cd backend && uvicorn app.main:app --reload --port 8000` | Start FastAPI backend with hot-reload |
| `dev:frontend` | `cd frontend && npm run dev` | Start Vite frontend dev server |
| `dev:convex` | `cd convex && npx convex dev` | Start Convex development sync |
| `install:all` | Install dependencies for all packages | Frontend, Convex, and Backend |
| `setup:backend` | Create Python venv and install requirements | One-time backend setup |

### Frontend Package (`/frontend/package.json`)

| Script | Command | Description |
|--------|---------|-------------|
| `dev` | `vite` | Start Vite development server |
| `build` | `tsc && vite build` | Type-check and build for production |
| `lint` | `eslint . --ext ts,tsx` | Run ESLint with zero warnings policy |
| `preview` | `vite preview` | Preview production build locally |

---

## Environment Setup

### Backend (`/backend/.env`)

Copy `.env.example` to `.env` and configure:

| Variable | Format | Description |
|----------|--------|-------------|
| `CONVEX_URL` | `https://xxx.convex.cloud` | Convex deployment URL |
| `CONVEX_DEPLOY_KEY` | `prod:xxx` | Convex deploy key for server-side access |
| `GROQ_API_KEY` | `gsk_xxx` | Groq API key for speech-to-text (Whisper) |
| `GEMINI_API_KEY` | `AIzaSy...` | Google Gemini API key for AI extraction |
| `JWT_SECRET` | `random-string` | Auth token signing secret |
| `JWT_EXP_MINUTES` | `1440` | Token lifetime in minutes |
| `HOST` | `0.0.0.0` | Server bind address |
| `PORT` | `8000` | Server port |
| `DEBUG` | `true`/`false` | Enable debug mode |

### Frontend (`/frontend/.env`)

Copy `.env.example` to `.env` and configure:

| Variable | Format | Description |
|----------|--------|-------------|
| `VITE_API_URL` | `http://localhost:8000` | Backend API URL |
| `VITE_CONVEX_URL` | `https://xxx.convex.cloud` | Convex deployment URL |

### Convex (`/convex/.env.local`)

Configure via Convex dashboard or:

```bash
cd convex && npx convex dev
```

---

## Project Structure

```
home-inventory/
├── backend/                # FastAPI backend
│   ├── app/
│   │   ├── main.py        # FastAPI app entry
│   │   ├── models/        # Pydantic schemas
│   │   ├── routers/       # API routes
│   │   └── services/      # Business logic
│   └── requirements.txt
├── frontend/              # React + Vite frontend
│   ├── src/
│   │   ├── api/          # API client
│   │   ├── components/   # React components
│   │   ├── hooks/        # Custom hooks
│   │   ├── pages/        # Route pages
│   │   └── types/        # TypeScript types
│   └── package.json
├── convex/                # Convex backend
│   ├── schema.ts         # Database schema
│   ├── items.ts          # Items queries/mutations
│   ├── locations.ts      # Locations queries/mutations
│   ├── loans.ts          # Loans queries/mutations
│   └── checkInOut.ts     # Check-in/out logic
└── docs/                  # Documentation
```

---

## Testing Procedures

### Manual Testing

1. Start all services: `npm run dev`
2. Open http://localhost:5173
3. Test voice input on Dashboard
4. Verify CRUD operations for Items, Locations, Loans

### TypeScript Validation

```bash
cd frontend && npx tsc --noEmit
```

### Python Syntax Check

```bash
cd backend && python -m py_compile app/main.py
```

---

## Code Style

- **Frontend**: ESLint with React hooks plugin, TypeScript strict mode
- **Backend**: Python type hints, Pydantic models for validation
- **Commits**: Follow conventional commits (`feat:`, `fix:`, `refactor:`)

See `~/.claude/rules/coding-style.md` for detailed guidelines.

---

## Architecture

- **Frontend**: React 18, TanStack Query, Zustand, TailwindCSS
- **Backend**: FastAPI, Pydantic v2, Groq (STT), Gemini (AI)
- **Database**: Convex (real-time, serverless)
- **Voice**: Groq Whisper for transcription, Gemini for intent extraction
