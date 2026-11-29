# Durations in env settings

LLM timeouts and retry backoff accept human-readable durations parsed by
`parse-duration` (`server/src/platform/durations.ts`):

| Variable | Default | Example |
|---|---|---|
| `LLM_CALL_TIMEOUT` | `60s` | `45s`, `2m` |
| `LLM_RETRY_MAX_DELAY` | `8s` | `5s` |
