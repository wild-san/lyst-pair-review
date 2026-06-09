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
