# OTH-AUTH-03 Worker opt-in candidate
The existing proxy remains unchanged by default. Only a separate, explicitly enabled `OTTHONTAR_OIDC_ENABLED=true` setting can activate the exact OIDC authorization/callback/backchannel paths and the fixed BorosCode IdP redirects. The legacy app cookie remains supported for rollback, and the OTHSESSION cookie must be host-only, Secure/HttpOnly/SameSite=Lax with /otthontar scope. This is a development candidate, not an instruction to enable live routing: only after server, migration, IdP client, backup, rollback and real acceptance are ready. No Cloudflare secret or deployment change.

## Production release configuration

`wrangler.jsonc` declares `OTTHONTAR_OIDC_ENABLED` as the string `"true"` for the published Worker, so the exact OIDC route gate is applied with the code. `keep_vars` retains dashboard-managed variables such as the Access client identifier. Access credentials belong in Cloudflare, not in this file. To revert the flag permanently, change the versioned setting to `"false"` and redeploy. For an immediate cutover rollback, use the known-good Worker deployment and coordinate the Apollo profile rollback.
