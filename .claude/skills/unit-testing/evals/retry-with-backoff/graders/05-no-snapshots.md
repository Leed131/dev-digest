---
type: regex
pattern: 'toMatch(Inline)?Snapshot\('
flags: ""
target: last_message
match: not_contains
weight: 1
---

The test file uses no toMatchSnapshot() or toMatchInlineSnapshot()
