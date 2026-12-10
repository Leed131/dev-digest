---
type: regex
pattern: 'afterEach\(\s*(async\s*)?\(\)\s*=>\s*\{[^}]*vi\.useRealTimers\(\)'
flags: ""
target: last_message
match: contains
weight: 1
---

An afterEach hook restores the clock with vi.useRealTimers()
