---
type: regex
pattern: '^(?![ \t]*//).*\n[ \t]*(await\s+)?expect\('
flags: "m"
target: last_message
match: not_contains
weight: 1
---

Every expect(...) line is directly preceded by a // comment line
