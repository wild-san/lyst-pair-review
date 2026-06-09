# Candidate Code Review Notes

Retailer search feature — `feature/retailer-search` branch.

## Summary

The feature's core logic — prefix search, API structure, serializer pattern — is sound. The main problem was a **field name mismatch**: the frontend (types, component) correctly uses `retailerType` — likely to avoid `type`, which is a reserved word in TypeScript/JavaScript contexts — but the backend serializer still exposed the model field as `type`. Badges never rendered. The lack of strict types (`any` everywhere) meant this wasn't caught at compile time.

**Fix (PR):** Map `type` → `retailerType` in `retailers.ts` at the API boundary. Backend keeps model naming; frontend types tightened; component unchanged.

---

## Request flow

```
User types → AutoComplete.handleChange → searchRetailers() [retailers.ts]
  → GET /api/retailers/search/?q=... [views.py]
  → Retailer.objects.filter(name__startswith=query)
  → JSON: [{ id, name, type }, ...]          ← backend contract
  → map to { id, name, retailerType }        ← retailers.ts boundary
  → setResults(data) → render retailer.retailerType
```

---

## Top findings (discuss these first)

1. **Badge bug (AC broken)** — API returned `type`, frontend expected `retailerType`. Monobrand/multibrand badges never rendered. Frontend test failed; backend test passed (asserted wrong shape).
2. **Type safety disabled** — `RetailersApiResponse = any`, `Retailer` interface unused, component used `any[]`. Contract mismatch not caught at compile time.
3. **No debounce / race conditions** — Every keystroke hits the API; stale responses can overwrite newer results when typing quickly.
4. **No error handling** — `retailers.ts` doesn't check `response.ok`; `AutoComplete` has no try/catch. Network/API failures fail silently with stale results on screen.
5. **Thin test coverage** — Backend: 1 happy-path test. Frontend tests exposed the badge bug but mocks initially used the backend's wrong field name (`type`).

---

## Bugs / acceptance criteria gaps

### 1. Field name mismatch — badges never show (High) — FIXED

- **Where:** `serializers.py` (backend), `AutoComplete.tsx`, `types/index.ts`
- **What:** Frontend uses `retailerType` (reasonable — `type` is a reserved word in TS/JS). Backend serializer exposed `type` from the Django model without renaming for the API contract.
- **Impact:** Broke AC #1 (show monobrand/multibrand). Names appeared; badges were empty.
- **Fix applied:** Map `type` → `retailerType` in `retailers.ts`. Backend unchanged. Frontend types define both `RetailerApiResponse` (raw API) and `Retailer` (app model).

### 2. No result ordering (Low–Medium)

- **Where:** `views.py` — no `.order_by("name")`
- **What:** Results return in arbitrary DB order.
- **Impact:** Design shows alphabetical list (Alexander McQueen, Adidas, …). Order may differ from design.
- **Fix:** `.order_by("name")`.

### 3. URL encoding — special characters in query (Medium)

- **Where:** `retailers.ts` — `?q=${query}` without `encodeURIComponent`
- **What:** Searching `"Wolf & Badger"` — the `&` breaks the query string.
- **Impact:** Broken search for retailer names with `&`, `%`, spaces, etc. Fixture data includes Wolf & Badger.
- **Fix:** `encodeURIComponent(query)`.

---

## UX

### Search behaviour

| Issue | Where | Suggestion |
|-------|-------|------------|
| No debouncing | `AutoComplete.tsx` `handleChange` | Debounce 200–300ms before calling API |
| Race conditions | `AutoComplete.tsx` | AbortController or request sequence counter |
| Empty query still calls API | `AutoComplete.tsx` | Short-circuit: `if (!query.trim()) { setResults([]); return; }` |
| No loading state | `AutoComplete.tsx` | Show spinner or skeleton while fetching |
| No error state | `AutoComplete.tsx` + `retailers.ts` | try/catch + user-facing error message |
| No empty-results message | `AutoComplete.tsx` | List hidden via CSS; consider "No retailers found" |

### Accessibility

- No `<label>` or `aria-label` on search input
- No combobox ARIA pattern (`role="combobox"`, `aria-expanded`, keyboard navigation)
- Results not selectable via keyboard (arrow keys, Enter)

### Form behaviour

- `<form>` has no `onSubmit` handler — Enter may trigger default submit behaviour
- Results are display-only (not clickable) — may be out of scope for AC

### What's fine

- Controlled input pattern (`value` + `onChange`) is correct
- CSS (`AutoComplete.css`) is close to design — card layout, badges, hover states
- `text-transform: capitalize` on badges works once `retailerType` is present

---

## API design

### Backend (`views.py`, `serializers.py`, `urls.py`)

**What's good:**
- GET-only endpoint — appropriate for read/search
- `/api/retailers/search/?q=...` is clear and explicit
- Empty query returns `[]` — sensible default
- Serializer pattern is idiomatic DRF
- Prefix filter (`startswith`) matches AC for e.g. `"ad"` → Adidas, not Wolf & Badger

**Improvements:**
- Trim whitespace: `query = query.strip()`
- Validate max query length for production
- Consider query param validation via DRF serializer
- **Naming:** Backend keeps `type` (matches Django model). Frontend maps at the API client boundary — not the serializer.

### Frontend (`retailers.ts`)

**Improvements:**
- Check `response.ok` before parsing JSON; throw on 4xx/5xx
- Hardcoded `http://localhost:8000/api` — use env var (`VITE_API_BASE`)
- Support `AbortSignal` for cancellable requests
- **Done:** Map/normalize `type` → `retailerType` at the API boundary

---

## Type safety & maintainability

### `types/index.ts`

- `RetailerApiResponse` — raw API shape with `type`
- `Retailer` interface with `retailerType` — app-level shape used by components
- **Was:** `RetailersApiResponse = any` — **Fixed:** `Retailer[]`
- **Was:** `Retailer` unused — **Fixed:** imported in `AutoComplete.tsx`

### `AutoComplete.tsx`

- **Was:** `props: any` unused, `results: any[]` — **Fixed:** no unused props, `Retailer[]`

### Contract alignment

| Layer | Brand type field |
|-------|------------------|
| Django model + backend API | `type` ✓ |
| `retailers.ts` (boundary) | maps `type` → `retailerType` ✓ |
| Frontend types + component + tests | `retailerType` ✓ |

**Lesson:** When naming differs for frontend ergonomics, map at the API client boundary — don't push frontend conventions into the backend serializer.

---

## Tests

### Backend (`tests.py`) — 1 test

**Covers:** Prefix match returns correct retailer; excludes non-matching retailer.

**Gaps:**
- Case insensitivity — document expected behaviour (`"ad"` → `"Adidas"`); important if moving from SQLite to PostgreSQL
- AC negative case: `"ad"` does not return `"Wolf & Badger"`
- Empty / whitespace query returns `[]`
- Multiple results and ordering
- Multibrand type in response
- Hardcoded `id: 1` — fragile if test order changes
- Response-shape test asserting keys `id`, `name`, `type`

### Frontend (`AutoComplete.test.tsx`) — 4 tests

**What's good:**
- Mocks API module — appropriate unit test isolation
- `waitFor` for async updates
- Badge test asserts monobrand/multibrand labels render

**After fix:** All tests pass. Frontend mocks `searchRetailers` (returns mapped `Retailer[]` with `retailerType`); backend asserts raw API shape with `type`.

**Other notes:**
- `"calls searchRetailers on input change"` — doesn't assert call count or debounce
- No tests for: errors, loading, race conditions, clearing input

### Test suite summary

| Suite | Status (after fix) | Confidence |
|-------|-------------------|------------|
| Backend | ✅ Pass | Low — one happy path |
| Frontend | ✅ Pass | Medium |

Backend tests assert the correct API shape (`type`). Frontend badge test validates the mapped app shape.

### Preventing type / contract issues going forward

**Primary fix is TypeScript, not more tests.** The badge bug happened because `RetailersApiResponse = any`, `results: any[]`, and the `Retailer` interface was unused.

**Recommended layering:**

| Priority | Action | Why |
|----------|--------|-----|
| 1 | Strict types — `Retailer[]`, remove `any` | Catches mismatches at compile time (best prevention) |
| 2 | Keep badge rendering test green | Regression guard for AC #1 |
| 3 | Backend response-shape test | Assert keys are `id`, `name`, `type` |
| 4 | Test `retailers.ts` mapping | Assert `type` → `retailerType` at boundary |
| 5 | Shared typed mock fixture for frontend tests | Single source of truth so mocks don't drift |

**Interview line:** *"The frontend naming was intentional — I'd map at the API client boundary in `retailers.ts`, keep the backend on `type`, and add a test for the mapping."*

---

## Production & scale

| Area | Current state | Concern |
|------|---------------|---------|
| SECRET_KEY | Hardcoded in `settings.py` | Must come from env var / secrets manager in production — never commit real keys |
| DEBUG | `True` in settings (with TODO) | Must be `False` in production |
| API URL | Hardcoded localhost | Won't work in staging/prod |
| CORS | localhost:5173 only | Needs config per environment |
| Database | SQLite (dev) | Not suitable for production; behaviour differs from Postgres (see below) |
| Search index | None on `name` | Slow at scale with prefix queries |
| Result limit | Unbounded | Could return huge lists |
| Rate limiting | None | Autocomplete can hammer backend without debounce |
| Auth | None | Fine for public search |

### Case behaviour is database-dependent

- **Where:** `views.py` — `name__startswith=query`
- **What:** On **SQLite** (this project), `startswith` uses `LIKE` which is case-insensitive — browser test confirms `"ad"` returns `"Adidas"`. On **PostgreSQL** (typical production DB), `startswith` is case-sensitive, so `"ad"` would *not* match `"Adidas"`.
- **Impact:** Not a visible bug locally; could break after migrating to Postgres unless addressed.
- **Fix:** Use `name__istartswith` for explicit, DB-agnostic case-insensitive search. Add a backend test documenting expected behaviour.

### Hardcoded SECRET_KEY

- **Where:** `backend/config/settings.py` — `SECRET_KEY = "django-insecure-dev-key-do-not-use-in-production"`
- **What:** Django secret key is committed in source. The value is clearly a dev placeholder and labelled as such, but the pattern is still wrong for anything beyond local exercise.
- **Impact:** In production, a leaked `SECRET_KEY` enables session forgery, password reset token tampering, and signed cookie manipulation.
- **Fix:** Load from environment variable (e.g. `os.environ["DJANGO_SECRET_KEY"]`); use a secrets manager in deployed environments. Never commit production keys.

**Scale note:** For large datasets, consider PostgreSQL prefix indexes, Elasticsearch, or dedicated search service. Current SQLite + unindexed `startswith` is fine for 25 fixtures only.

---

## Architecture suggestions

### What's already good

- Monorepo with clear `backend/` + `frontend/` split and root `Makefile`
- Django app per domain (`retailers` owns model, views, serializer, tests)
- Frontend layering: `api/` → `types/` → `components/`
- API boundary mapping in `retailers.ts` (backend keeps `type`, frontend uses `retailerType`)

### High-value improvements

| Suggestion | Where | Why |
|------------|-------|-----|
| **`useRetailerSearch` hook** | `frontend/src/hooks/` | Separate search logic (debounce, loading, errors, race handling) from UI rendering |
| **Backend service layer** | `retailers/services.py` | Move query logic out of `views.py`; easier to test and swap search implementation later |
| **Thin HTTP client** | `frontend/src/api/client.ts` | Centralise base URL, encoding, `response.ok`, JSON parsing — `retailers.ts` only maps domain |
| **Env-based config** | `settings.py`, `VITE_API_BASE` | Same codebase runs in dev/staging/prod without hardcoded localhost |

### Formalising the API contract (preventing drift)

The badge bug was a contract mismatch. TypeScript alone isn't enough if types are manual and unchecked at runtime. Layer defences:

| Approach | Effort | Best for |
|----------|--------|----------|
| **1. OpenAPI + generated TS types** | Medium | Long-term, multiple consumers — **best overall** |
| **2. Runtime validation at boundary (Zod)** | Low–medium | This project — validate wire format in `retailers.ts` |
| **3. Backend response-shape tests** | Low | Quick win — assert `{ id, name, type }` in pytest |
| **4. Contract / integration test** | Medium | CI runs frontend against real backend (or MSW from recorded response) |
| **5. Consumer-driven contracts (Pact)** | High | Large teams, many services — overkill here |

**Recommended for this project:**

1. **OpenAPI schema from DRF** — use `drf-spectacular` to auto-generate a spec from the serializer. Single source of truth derived from backend code.
2. **Generate frontend types** — `openapi-typescript` produces `RetailerApiResponse` from the spec. Manual interfaces can't drift.
3. **Validate at the boundary** — Zod schema in `retailers.ts` parses the response before mapping. Runtime catch if backend changes unexpectedly.
4. **Backend shape test** — pytest asserts response keys and enum values.

```typescript
// retailers.ts — conceptual
const RetailerApiResponseSchema = z.object({
  id: z.number(),
  name: z.string(),
  type: z.enum(["monobrand", "multibrand"]),
});

const data = RetailerApiResponseSchema.array().parse(await response.json());
return data.map(({ id, name, type }) => ({ id, name, retailerType: type }));
```

**Interview line:** *"I'd generate OpenAPI from DRF and TypeScript types from that spec, then validate at the API client boundary with Zod. Types catch mistakes at compile time; schema tests and runtime parsing catch them in CI and production."*

### Don't over-engineer (yet)

- No Redux, BFF, or microservices for one search feature
- Function-based Django view is fine until the API grows
- Local component state is appropriate at this scale

---

## Production readiness roadmap

Prioritised changes to make the feature production-worthy. ✅ = done in fix PR.

### P0 — Must fix before production (correctness & security)

| # | Change | Where | Why |
|---|--------|-------|-----|
| 1 | ✅ Map API response at boundary | `retailers.ts` | Badges work; AC #1 met |
| 2 | ✅ Strict frontend types | `types/index.ts`, `AutoComplete.tsx` | Prevents contract drift at compile time |
| 3 | Error handling on API calls | `retailers.ts`, hook/component | Check `response.ok`; handle network/500; don't show stale results |
| 4 | Environment-based config | `settings.py`, `retailers.ts` | `SECRET_KEY`, `DEBUG=False`, `ALLOWED_HOSTS`, CORS, `VITE_API_BASE` from env |
| 5 | URL-encode search query | `retailers.ts` | `encodeURIComponent(query)` — fixes Wolf & Badger and special chars |
| 6 | Debounce + cancel stale requests | `useRetailerSearch` hook | Prevents API hammering and wrong results when typing fast |

**Exit criteria:** Feature works reliably under normal and error conditions; no secrets/debug in prod config.

### P1 — High priority (reliability, UX, confidence)

| # | Change | Where | Why |
|---|--------|-------|-----|
| 7 | Loading & error UI states | `AutoComplete` / hook | User feedback while fetching; message on failure |
| 8 | Empty-query short-circuit | Hook | Skip API call when input empty; clear results locally |
| 9 | Backend input validation | `views.py` | `.strip()` on `q`; max length limit |
| 10 | `istartswith` + ordering | `views.py` / `services.py` | Case-insensitive on Postgres; alphabetical results |
| 11 | Expand test coverage | `tests.py`, hook/API tests | Prefix negative case, empty query, errors, boundary mapping |
| 12 | Runtime validation (Zod) | `retailers.ts` | Catch API shape changes at runtime |
| 13 | Form submit guard | `AutoComplete.tsx` | `preventDefault` on Enter |
| 14 | Log API errors (structured) | `retailers.ts`, `views.py` | Capture status code, query length (not raw PII) on failure — foundation for debugging |

**Exit criteria:** Good UX under load; tests cover happy path + key edge cases; failures are diagnosable from logs.

### P2 — Medium priority (maintainability & operability)

| # | Change | Where | Why |
|---|--------|-------|-----|
| 15 | Extract `useRetailerSearch` hook | `frontend/src/hooks/` | Separate I/O from UI |
| 16 | Backend service layer | `retailers/services.py` | Search logic testable without HTTP |
| 17 | Thin HTTP client | `api/client.ts` | Shared fetch: base URL, encoding, errors |
| 18 | OpenAPI + generated TS types | Backend + build | Single source of truth for API contract |
| 19 | Split Django settings | `config/settings/` | `base`, `local`, `production` |
| 20 | Accessibility basics | `AutoComplete` | `aria-label`, combobox pattern, keyboard nav |
| 21 | Empty-results message | `AutoComplete` | "No retailers found" |
| 22 | Result limit on API | `views.py` | Cap results or paginate |
| 23 | Request ID / correlation ID | Backend middleware + `retailers.ts` header | Tie frontend errors to backend logs for a single search request |

### P3 — Scale & hardening (when traffic/data grows)

| # | Change | Where | Why |
|---|--------|-------|-----|
| 24 | PostgreSQL + index on `name` | DB | SQLite not prod-ready; prefix search needs indexing |
| 25 | Rate limiting | API gateway / DRF | Protect search from abuse |
| 26 | Caching | Redis/CDN | Reduce DB load on popular prefixes |
| 27 | Health checks | Django `/health/` | Load balancer readiness |
| 28 | CI pipeline | GitHub Actions | Lint, test, optional integration test |
| 29 | Dedicated search | Elasticsearch etc. | Only if retailer count hits millions |

### Observability

You can't operate what you can't see. Layer observability alongside P1–P3 — start minimal in P1, expand as traffic grows.

#### Logs (P1 → P2)

| Item | Where | What to log |
|------|-------|-------------|
| Structured backend logging | Django + JSON formatter | Request method, path, status, duration, `q` length (not full query if sensitive) |
| Search-specific events | `views.py` / `services.py` | Result count, empty vs non-empty, validation failures |
| Frontend error logging | `retailers.ts`, hook | Failed fetch: status, endpoint, correlation ID — send to console in dev, service in prod |
| Correlation IDs | Middleware + API client | `X-Request-ID` on every request — links browser error to server log line |

#### Metrics (P2 → P3)

| Metric | Type | Why |
|--------|------|-----|
| Search request rate | Counter | Traffic volume, capacity planning |
| Search latency (p50/p95/p99) | Histogram | Autocomplete must feel fast — alert on p95 > threshold |
| Error rate (4xx/5xx) | Counter | API health |
| Zero-result rate | Counter | Product signal — are users finding retailers? |
| Cancelled / aborted requests | Counter | Detect race-condition or debounce issues in the wild |

**Tools:** Prometheus + Grafana, Datadog, or CloudWatch — pick what the org already uses.

#### Traces (P3)

| Item | Why |
|------|-----|
| Distributed tracing (OpenTelemetry) | See full path: browser → API → DB query time |
| Span on `search_retailers` view | Identify slow DB vs serialization |

Useful when latency spikes and logs alone don't show where time is spent.

#### Alerting (P3)

| Alert | Condition |
|-------|-----------|
| High error rate | 5xx > 1% over 5 min |
| High latency | p95 search > 500ms |
| Health check failing | `/health/` down |

#### Frontend monitoring (P2)

| Item | Why |
|------|-----|
| Error tracking (Sentry, etc.) | Uncaught promise rejections, render errors |
| Real User Monitoring (optional) | Actual search-to-result latency in production browsers |

#### Observability priority summary

| Phase | Focus |
|-------|-------|
| P1 | Log API errors with context |
| P2 | Structured logs, correlation IDs, basic frontend error reporting |
| P3 | Metrics dashboards, alerting, tracing |

**Interview line:** *"I'd start with structured logs and correlation IDs so I can debug search failures end-to-end, then add metrics on latency and error rate, and tracing only once we need to diagnose performance at scale."*

### Suggested implementation order

1. **Sprint 1 (P0):** 3 → 4 → 5 → 6 — error handling, env config, encoding, debounce/cancel
2. **Sprint 2 (P1):** 7–14 — UX states, validation, backend search, tests, Zod, basic error logging
3. **Sprint 3 (P2):** 15–23 — hook, service layer, OpenAPI, a11y, correlation IDs, frontend error tracking
4. **Sprint 4 (P3):** 24–29 + observability metrics/traces/alerts — scale and operability

### Status summary

| Status | Items |
|--------|-------|
| ✅ Done | Badge fix, boundary mapping, `Retailer[]` types |
| 🔴 P0 remaining | Error handling, env config, URL encoding, debounce/races |
| 🟠 P1 remaining | Loading/error UI, validation, `istartswith`, tests, Zod, error logging |
| 🟡 P2 remaining | Hook, service layer, OpenAPI, a11y, correlation IDs, frontend monitoring |
| ⚪ P3 | Postgres, rate limits, metrics/traces/alerts, search at scale |

**Interview line:** *"The feature logic is fine — production readiness is about layering: P0 correctness and security first, then UX and tests, then structure and contract formalisation, scale only when justified."*

---

## What's done well

- Clean project structure — API client, types, component separation
- Backend search logic is simple and correct for prefix matching
- DRF serializer + model enum for retailer type is clean
- Frontend choice of `retailerType` avoids TS/JS `type` keyword confusion
- Frontend tests use Testing Library + mocked API appropriately
- CORS configured for local dev
- CSS matches design reasonably well

---

## Quick fixes for the pairing session

Ordered by impact and effort:

| # | Fix | File | Status |
|---|-----|------|--------|
| 1 | Map `type` → `retailerType` at API boundary | `retailers.ts` | ✅ Done in PR |
| 2 | Add `RetailerApiResponse` + `Retailer[]` types | `types/index.ts`, `AutoComplete.tsx` | ✅ Done in PR |
| 3 | Backend keeps `type`; frontend tests mock mapped shape | `tests.py`, `AutoComplete.test.tsx` | ✅ Done in PR |
| 4 | Add `encodeURIComponent(query)` | `retailers.ts` | ~1 min |
| 5 | Add `if (!response.ok) throw new Error(...)` | `retailers.ts` | ~3 min |
| 6 | Change `name__startswith` → `name__istartswith` | `views.py` | ~1 min |
| 7 | Add `.order_by("name")` | `views.py` | ~1 min |

---

## Questions I'd raise in the pairing session

- Confirm `retailerType` as the frontend app-level field — backend keeps `type`; mapping belongs in `retailers.ts`.
- Should an empty search show all retailers, or return nothing? The current `[]` response is fine but worth confirming as a product decision.
- What's the expected retailer count at scale — hundreds, thousands, millions? That determines whether pagination and a DB index matter now or later.
- Are we planning to move from SQLite to PostgreSQL? If so, `istartswith` is a one-word insurance policy.
- Is keyboard navigation / ARIA in scope for this feature, or deferred?

---

## Interview talking points

1. **Lead with the badge bug** — trace API (`type`) → missing boundary mapping → component (`retailerType`). Fix belongs in `retailers.ts`, not the serializer.
2. **Type safety story** — `any` at every layer meant TypeScript couldn't help. Tightening types prevents recurrence.
3. **UX depth** — debounce, race conditions, error handling show production thinking, not just "does it run".
4. **Tests as documentation** — backend test asserted the wrong shape and passed. Frontend badge test was the useful signal.
5. **Be balanced** — acknowledge what's good (prefix logic, API structure, intentional frontend naming) before the gaps.

---

## Manual checks to try in browser

- [x] Search `"A"` — names and badges appear (after fix)
- [x] Search `"ad"` — Adidas appears (case-insensitive on SQLite; prefix AC met)
- [ ] Search `"ad"` — Wolf & Badger should NOT appear (prefix AC)
- [ ] Type quickly — do results flicker? (race condition)
- [ ] Compare result order to design mockup
