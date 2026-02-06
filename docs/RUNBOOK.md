# Operations Runbook

## Deployment Procedures

### Prerequisites

- Convex account with deployment configured
- API keys for Groq and Gemini
- Node.js 18+ and Python 3.10+ on target environment

### Frontend Deployment

```bash
cd frontend

# Build production bundle
npm run build

# Output in dist/ - deploy to static hosting (Vercel, Netlify, etc.)
```

**Environment Variables for Production:**
- Set `VITE_API_URL` to production backend URL
- Set `VITE_CONVEX_URL` to Convex production deployment

### Backend Deployment

```bash
cd backend

# Install dependencies
pip install -r requirements.txt

# Run with Uvicorn (production)
uvicorn app.main:app --host 0.0.0.0 --port 8000
```

**For Production:**
- Use gunicorn with uvicorn workers: `gunicorn app.main:app -k uvicorn.workers.UvicornWorker`
- Configure reverse proxy (nginx/Caddy) with HTTPS
- Set `DEBUG=false` in environment
- Set `JWT_SECRET` (and optional `JWT_EXP_MINUTES`) for auth tokens

### Convex Deployment

```bash
cd convex

# Deploy to production
npx convex deploy
```

---

## Monitoring and Alerts

### Health Checks

| Service | Endpoint | Expected |
|---------|----------|----------|
| Backend API | `GET /api/stats` | 200 OK |
| Convex | Dashboard metrics | Active connections |
| Frontend | Root URL loads | React app renders |

### Key Metrics to Monitor

- **Backend**
  - Response times for `/api/voice/process` (voice processing)
  - Error rate on Groq/Gemini API calls
  - Memory usage during audio processing

- **Convex**
  - Query/mutation latency
  - Function invocation count
  - Storage usage

- **Frontend**
  - Core Web Vitals (LCP, FID, CLS)
  - API error rates
  - Voice input success rate

### Log Locations

- **Backend**: stdout/stderr (configure logging handler)
- **Convex**: Convex dashboard logs
- **Frontend**: Browser console, error boundaries

---

## Common Issues and Fixes

### Voice Input Not Working

**Symptoms:** Microphone button doesn't respond, no transcription

**Diagnosis:**
1. Check browser microphone permissions
2. Verify Groq API key is valid
3. Check backend logs for transcription errors

**Fix:**
```bash
# Verify Groq API key
curl -X POST https://api.groq.com/openai/v1/audio/transcriptions \
  -H "Authorization: Bearer $GROQ_API_KEY" \
  -F file=@test.webm -F model=whisper-large-v3
```

### Gemini Extraction Fails

**Symptoms:** Voice commands recognized but action not extracted

**Diagnosis:**
1. Check backend logs for Gemini errors
2. Verify GEMINI_API_KEY is valid
3. Check for rate limiting

**Fix:**
```bash
# Test Gemini API
curl "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=$GEMINI_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"contents":[{"parts":[{"text":"Hello"}]}]}'
```

### Convex Connection Issues

**Symptoms:** Data not syncing, real-time updates not working

**Diagnosis:**
1. Check CONVEX_URL is correct
2. Verify deployment is active in Convex dashboard
3. Check for WebSocket blocking (firewalls, proxies)

**Fix:**
```bash
# Redeploy Convex
cd convex && npx convex deploy

# Or reset development environment
npx convex dev --reset
```

### Frontend Build Failures

**Symptoms:** `npm run build` fails with TypeScript errors

**Diagnosis:**
```bash
cd frontend && npx tsc --noEmit
```

**Common Fixes:**
- Pre-existing type issues (ImportMeta.env) - add vite-env.d.ts
- Missing types - install @types/* packages
- Strict null checks - add proper guards

### Backend Import Errors

**Symptoms:** `ModuleNotFoundError` on startup

**Fix:**
```bash
cd backend
source venv/bin/activate  # Ensure venv is active
pip install -r requirements.txt
```

---

## Rollback Procedures

### Frontend Rollback

1. **Vercel/Netlify**: Use dashboard to deploy previous version
2. **Manual**: Restore previous `dist/` folder or redeploy from git tag

### Backend Rollback

1. Stop current service
2. Checkout previous version: `git checkout v1.x.x`
3. Restart: `uvicorn app.main:app --host 0.0.0.0 --port 8000`

### Convex Rollback

Convex doesn't support direct rollback. Options:

1. **Revert code and redeploy:**
   ```bash
   git revert HEAD
   cd convex && npx convex deploy
   ```

2. **Manual data restoration:**
   - Export data from Convex dashboard
   - Clear affected tables
   - Re-import clean data

### Database Recovery

Convex provides automatic backups. For manual recovery:

1. Go to Convex dashboard > Settings > Backups
2. Download backup snapshot
3. Create new deployment
4. Import backup data

---

## Emergency Contacts

| Service | Support |
|---------|---------|
| Convex | https://discord.gg/convex |
| Groq | https://console.groq.com/docs |
| Gemini | https://ai.google.dev/docs |

---

## Maintenance Windows

### Recommended Schedule

- **Convex schema changes**: During low-traffic hours
- **API key rotation**: Monthly, with overlap period
- **Dependency updates**: Weekly in dev, monthly in prod

### Pre-Maintenance Checklist

- [ ] Notify users of planned downtime
- [ ] Backup current configuration
- [ ] Test changes in development
- [ ] Prepare rollback plan
- [ ] Monitor after deployment
