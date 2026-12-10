---
type: regex
pattern: '(vi\.setSystemTime\(\s*(new Date\(\s*["\x27\x60\d]|\d)|new Date\(\s*["\x27\x60\d][\s\S]*vi\.setSystemTime\()'
flags: ""
target: last_message
match: contains
weight: 1
---

The test file pins the clock to a fixed literal date with vi.setSystemTime(...) (inline or via a constant)
