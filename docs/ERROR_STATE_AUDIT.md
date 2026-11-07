# Network call → loading / error / retry audit

| Call                             | Loading                                   | Error UX                                            | Retry                               |
| -------------------------------- | ----------------------------------------- | --------------------------------------------------- | ----------------------------------- |
| Threats aggregate (`useThreats`) | Query `isLoading` / sheet refresh spinner | Offline pill + empty states (fresh/stale/none/mock) | Pull-to-refresh / refetch           |
| Intel proxy providers            | Via threats query                         | Source freshness sheet shows status/error           | Refresh connection on Intel Sources |
| Places (`useEmergencyServices`)  | `isLoading`                               | Empty services rows + attribution                   | Pull-to-refresh on sheet            |
| Auth sign-in / magic link        | Button disabled + busy                    | Inline error text                                   | Re-tap                              |
| Team RPCs (create/join/leave/…)  | Busy flags on Teams screen                | Friendly mapped errors (rate limit, ownership)      | Re-tap                              |
| Chat send                        | Optimistic pending                        | Failed bubble + tap-to-retry; rate-limit message    | Tap failed row                      |
| Location upsert                  | Sharing pill while on                     | Stop sharing on permission deny                     | Re-enable from explainer            |
| Avatar upload                    | Busy on Profile                           | Inline error                                        | Re-choose                           |
| Push registration                | Status text                               | Permission denied message                           | Refresh token button                |
| Delete account                   | Busy on destructive button                | Inline error (incl. transfer ownership)             | Fix + re-auth + retry               |

Offline: threat layer falls back to cache with offline pill; places/chat need network (friendly errors).
