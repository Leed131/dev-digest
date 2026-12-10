---
type: regex
pattern: '(vi\.mock\(\s*["\x27\x60]\./stale-review|vi\.spyOn\([^)]*["\x27\x60]isReviewStale)'
flags: ""
target: last_message
match: not_contains
weight: 1
---

Practice 3: isReviewStale itself is not mocked
