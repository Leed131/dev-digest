---
name: deprecation-policy
description: Flag a route or response field removed without a deprecation period; require it to be marked deprecated and kept for one release.
type: security
---
# Deprecation policy

Public API is removed in two steps: first deprecate, then remove in a later
release. A silent removal is a breaking change.

## WARNING
- A route or field removed in the same PR that adds its replacement. Keep
  both, mark the old one deprecated, and remove it in a later release.
- A deprecated route or field with no marker (JSDoc `@deprecated`, OpenAPI
  `deprecated: true`, or a `Deprecation` / `Sunset` response header) that names
  the replacement.

## SUGGESTION
- Log or count calls to a deprecated route, so removing it later is safe.

## Example
Bad — the old route is deleted in the PR that adds the new one:
```ts
- router.get('/api/blog/comments', listComments)
+ router.get('/api/comments', listComments)
```
Good — the old route stays, is marked deprecated and points to the new one:
```ts
router.get('/api/comments', listComments)
/** @deprecated use GET /api/comments — removed in v3 */
router.get('/api/blog/comments', (req, res) => {
  res.set('Deprecation', 'true').set('Link', '</api/comments>; rel="successor-version"')
  return listComments(req, res)
})
```
