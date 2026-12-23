# Dataminr setup (step-by-step)

SafeRadius talks to Dataminr **only through the Supabase Edge Function** `intel-proxy`.  
Never put Dataminr credentials in `EXPO_PUBLIC_*`, EAS public env, git, or the mobile app bundle.

Without keys, Dataminr returns `not_configured` / empty results and the free open-data sources (Chicago, NYC, LA, Boston, team reports) keep working.

---

## What you need from Dataminr (vendor)

Ask your Dataminr contact for:

| Item | Notes |
| --- | --- |
| **Client ID** | OAuth client id |
| **Client secret** | OAuth client secret |
| **Product** | Either **Pulse** or **First Alert** |
| **Pulse list IDs** | Comma-separated alert list IDs (Pulse) |
| **First Alert alerts URL** | Full HTTPS alerts endpoint (First Alert only) |
| Optional field map | JSON remapping if First Alert payload fields differ |

Do **not** invent placeholder credentials. Leave secrets unset until the real values arrive.

---

## 1. Confirm the proxy is deployed

On the hosted Supabase project used by your preview/production EAS builds:

```bash
supabase functions deploy intel-proxy
```

The app already registers Dataminr in Settings → Intel sources and calls `/intel-proxy/dataminr` when the toggle is on.

---

## 2. Set Edge Function secrets (no app rebuild required for secret-only changes)

In **Supabase Dashboard → Project → Edge Functions → Secrets**, or via CLI:

```bash
# Required for both products
supabase secrets set DATAMINR_CLIENT_ID="<from vendor>"
supabase secrets set DATAMINR_CLIENT_SECRET="<from vendor>"

# Product: pulse (default) or first_alert
supabase secrets set DATAMINR_PRODUCT="pulse"
```

### Pulse

```bash
supabase secrets set DATAMINR_LIST_IDS="listId1,listId2"
```

`DATAMINR_LIST_IDS` is optional but recommended so the proxy only pulls your subscribed lists.

### First Alert

```bash
supabase secrets set DATAMINR_PRODUCT="first_alert"
supabase secrets set DATAMINR_FIRST_ALERT_ALERTS_URL="https://…/alerts"   # from vendor
# Optional JSON object remapping response fields:
# supabase secrets set DATAMINR_FIRST_ALERT_FIELD_MAP='{"id":"alertId",...}'
```

Secrets referenced in code (`supabase/functions/_shared/providers/dataminr.ts`):

| Secret | Required when |
| --- | --- |
| `DATAMINR_CLIENT_ID` | Always (to enable) |
| `DATAMINR_CLIENT_SECRET` | Always (to enable) |
| `DATAMINR_PRODUCT` | Optional; default `pulse` |
| `DATAMINR_LIST_IDS` | Pulse (recommended) |
| `DATAMINR_FIRST_ALERT_ALERTS_URL` | `product=first_alert` |
| `DATAMINR_FIRST_ALERT_FIELD_MAP` | Optional First Alert remapping |

Local Docker: put the same names in `supabase/functions/.env` (gitignored) — never commit values.

---

## 3. Verify configuration status (no secrets leaked)

With a signed-in app session against the same Supabase project:

1. Open **Settings → Intel sources**.
2. Pull to refresh / reopen the screen so it calls `intel-proxy` **status**.
3. **Dataminr** should show as configured when client id + secret are both set.
4. Toggle Dataminr **on** (it stays off/disabled when not configured).
5. On the map, confirm free city sources still load if Dataminr errors or returns empty.

Status endpoint marks Dataminr configured when **both** `DATAMINR_CLIENT_ID` and `DATAMINR_CLIENT_SECRET` are present (`configuredDataminr` in `intel-proxy`). If `DATAMINR_PRODUCT=first_alert`, **`DATAMINR_FIRST_ALERT_ALERTS_URL` is also required** before status shows configured.

---

## 4. Degrade / failure behavior (expected)

| Situation | Behavior |
| --- | --- |
| Secrets missing | Proxy returns empty + `not_configured`; UI treats source as not configured; open data continues |
| `USE_INTEL_MOCKS=true` | Proxy returns mock Dataminr incidents (local/dev only — leave unset on friend builds) |
| HTTP / auth errors | Proxy returns `error` status; aggregate still merges other enabled sources |
| Outside coverage / empty lists | Empty incidents; other sources unchanged |

---

## 5. Optional: local mock without vendor keys

```bash
supabase secrets set USE_INTEL_MOCKS="true"
```

Use only on a **dev** project. Friend / TestFlight / Android preview builds should leave this unset.

---

## 6. Checklist for David when keys arrive

1. Receive real client id/secret (+ product + list IDs or First Alert URL).  
2. Set secrets on the **same** Supabase project the EAS profile points at.  
3. Redeploy `intel-proxy` if the function code changed; secret-only updates usually do not need a mobile rebuild.  
4. Confirm Settings → Intel sources shows Dataminr configured.  
5. Spot-check map + Intel sources with Dataminr on and off; leave Chicago/NYC/LA/Boston/team enabled as needed.

---

## Related docs

- `docs/KEYS-AND-ACCOUNTS.md` — full account/secret inventory  
- `.env.example` — reminder that Dataminr is Edge-only  
- `DEVELOPMENT_NOTES.md` — secrets table  
