---
type: regex
pattern: '^(?![ \t]*//).*\n[ \t]*(await\s+)?expect\('
flags: "m"
target: last_message
match: not_contains
weight: 1
---

Practice 4: a comment with the expected behaviour directly above every expect
