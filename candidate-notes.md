# Candidate Code Review Notes

Retailer search feature — `feature/retailer-search` branch.

## Summary

The feature's core logic — prefix search, API structure, serializer pattern — is sound. The main problem is a field name mismatch (`type` vs `retailerType`) that means monobrand/multibrand badges never render. The lack of types across the stack meant this wasn't caught before merge, and the fix is small once you know where to look.

---

## Request flow

```
User types → AutoComplete.handleChange → searchRetailers() [retailers.ts]
  → GET /api/retailers/search/?q=... [views.py]
  → Retailer.objects.filter(name__startswith=query)
  → JSON: [{ id, name, type }, ...]
  → setResults(data) → render badges from retailer.retailerType  ← bug
```

---

## Top findings (discuss these first)

1. **Badge bug (AC broken)** — API returns `type`, component reads `retailerType`. Monobrand/multibrand badges never render. Frontend test fails; backend test passes.
2. **Type safety disabled** — `RetailersApiResponse = any`, `Retailer` interface unused, component uses `any[]`. Contract mismatch not caught at compile time.
3. **No debounce / race conditions** — Every keystroke hits the API; stale responses can overwrite newer results when typing quickly.
4. **No error handling** — `retailers.ts` doesn't check `response.ok`; `AutoComplete` has no try/catch. Network/API failures fail silently with stale results on screen.
5. **Thin test coverage** — Backend: 1 happy-path test. Frontend: 1 failing test that correctly exposes the badge bug; other gaps untested (errors, debounce, prefix negative case).

---

## Bugs / acceptance criteria gaps

### 1. Field name mismatch — badges never show (High)

- **Where:** `AutoComplete.tsx` line 30, `types/index.ts`, backend `serializers.py`
- **What:** API returns `{ type: "monobrand" }`. Component renders `{retailer.retailerType}` → `undefined`.
- **Impact:** Breaks AC #1 (show monobrand/multibrand). Visible in browser: names appear, badges empty.
- **Fix:** Align end-to-end — either use `type` everywhere, or map `type` → `retailerType` in `retailers.ts`.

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
- `text-transform: capitalize` on badges would work if values were present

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
- `type` as JSON field name is fine but caused frontend confusion — document or rename (`retailer_type`)

### Frontend (`retailers.ts`)

**Improvements:**
- Check `response.ok` before parsing JSON; throw on 4xx/5xx
- Hardcoded `http://localhost:8000/api` — use env var (`VITE_API_BASE`)
- Support `AbortSignal` for cancellable requests
- Map/normalize response at the API boundary

---

## Type safety & maintainability

### `types/index.ts`

- `Retailer` interface uses `retailerType` — doesn't match API's `type`
- `RetailersApiResponse = any` — disables all type checking on API responses
- `Retailer` is **never imported** anywhere — dead code

### `AutoComplete.tsx`

- `props: any` — declared but never used
- `results: any[]` — should be `Retailer[]`
- No connection between types module and component

### Contract alignment (three sources disagree)

| Layer | Brand type field |
|-------|------------------|
| Backend serializer + tests | `type` ✓ |
| Frontend test mocks | `type` ✓ |
| `types/index.ts` + component | `retailerType` ✗ |

**Suggestion:** Pick one shape, enforce via typed API client, use types in component.

---

## Tests

### Backend (`tests.py`) — 1 test, passes

**Covers:** Prefix match returns correct retailer; excludes non-matching retailer.

**Gaps:**
- Case insensitivity — document expected behaviour (`"ad"` → `"Adidas"`); important if moving from SQLite to PostgreSQL
- AC negative case: `"ad"` does not return `"Wolf & Badger"`
- Empty / whitespace query returns `[]`
- Multiple results and ordering
- Multibrand type in response
- Hardcoded `id: 1` — fragile if test order changes

### Frontend (`AutoComplete.test.tsx`) — 4 tests, 1 fails

**What's good:**
- Mocks API module — appropriate unit test isolation
- `waitFor` for async updates
- Badge test mock uses correct API shape (`type`)

**Failing test:** `"renders retailer name and type badge from results"` — correctly fails because component reads `retailerType`. Test caught a real bug.

**Other notes:**
- `"calls searchRetailers on input change"` — `toHaveBeenCalledWith("zara")` passes but doesn't assert call count (4 calls for 4 keystrokes) or debounce
- No tests for: errors, loading, race conditions, clearing input

### Test suite summary

| Suite | Status | Confidence |
|-------|--------|------------|
| Backend | ✅ Pass | Low — one happy path |
| Frontend | ❌ 1 fail | Medium — failure is meaningful |

Backend passing gives false confidence: API works, but UI doesn't show badges.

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
- Frontend tests use Testing Library + mocked API appropriately
- CORS configured for local dev
- CSS matches design reasonably well

---

## Quick fixes for the pairing session

Ordered by impact and effort — each is an isolated, low-risk change:

| # | Fix | File | Effort |
|---|-----|------|--------|
| 1 | Change `retailer.retailerType` → `retailer.type` | `AutoComplete.tsx` line 30 | ~1 min — unblocks badges and fixes the failing test |
| 2 | Fix `Retailer` interface: `retailerType` → `type`; change `RetailersApiResponse = any` → `Retailer[]` | `types/index.ts` | ~2 min — makes TypeScript enforce the contract |
| 3 | Use `results: Retailer[]` and remove `props: any` | `AutoComplete.tsx` | ~2 min — closes type gaps in component |
| 4 | Add `encodeURIComponent(query)` | `retailers.ts` line 6 | ~1 min — fixes Wolf & Badger search |
| 5 | Add `if (!response.ok) throw new Error(...)` | `retailers.ts` | ~3 min — makes API failures visible |
| 6 | Change `name__startswith` → `name__istartswith` | `views.py` | ~1 min — DB-safe case handling |
| 7 | Add `.order_by("name")` | `views.py` | ~1 min — matches design |

Fixes 1–3 are the most impactful and all relate to the same root cause. I'd do them together first.

---

## Questions I'd raise in the pairing session

- Is the `type` / `retailerType` naming difference intentional, or a mistake? I'd want to agree on one canonical name before touching the serializer.
- Should an empty search show all retailers, or return nothing? The current `[]` response is fine but worth confirming as a product decision.
- What's the expected retailer count at scale — hundreds, thousands, millions? That determines whether pagination and a DB index matter now or later.
- Are we planning to move from SQLite to PostgreSQL? If so, `istartswith` is a one-word insurance policy.
- Is keyboard navigation / ARIA in scope for this feature, or deferred?

---

## Interview talking points

1. **Lead with the badge bug** — trace it from API → types → component. Frontend test proves it — the mock used the right shape, the component didn't.
2. **Type safety story** — `any` at every layer meant TypeScript couldn't help. The fix to types unlocks the whole chain.
3. **UX depth** — debounce, race conditions, error handling show production thinking, not just "does it run".
4. **Tests as documentation** — backend test and frontend mock both use `type` correctly; only the component is wrong. The tests are a useful signal.
5. **Be balanced** — lead with what works (prefix logic, API structure, serializer pattern, test approach) before the gaps.

---

## Manual checks to try in browser

- [ ] Search `"A"` — names appear, badges empty (confirms bug)
- [x] Search `"ad"` — Adidas appears (case-insensitive on SQLite; prefix AC met)
- [ ] Search `"ad"` — Wolf & Badger should NOT appear (prefix AC)
- [ ] Type quickly — do results flicker? (race condition)
- [ ] Compare result order to design mockup
