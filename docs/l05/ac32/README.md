# L05 — Onboarding Generator demo on an unfamiliar repo (AC-32 + manual demo)

Spec: [`specs/2026-12-05-onboarding-generator/spec.md`](../../../specs/2026-12-05-onboarding-generator/spec.md).

Repo: [`sindresorhus/ky`](https://github.com/sindresorhus/ky) (98 indexed files), imported on a Mac with a real OpenRouter key, 2026-12-06.

API log — exactly one generate line; four later GETs of the tour made no LLM call:

```
onboarding.generate repo=sindresorhus/ky status=ready llm_calls=1 attempts=1 tokens_in=1827 tokens_out=3859 cost_usd=0.00026726
```

| Tour (status, model, tokens, cost) | Full width: architecture overview + module graph |
|---|---|
| ![tour](1-tour-ky.png) | ![full](2-tour-ky-full.png) |
