---
type: regex
pattern: 'Date\.now\(\)|new Date\(\s*\)|Math\.random\(\)'
flags: ""
target: last_message
match: not_contains
weight: 1
---

The test file never calls Date.now(), new Date() without arguments, or Math.random()
