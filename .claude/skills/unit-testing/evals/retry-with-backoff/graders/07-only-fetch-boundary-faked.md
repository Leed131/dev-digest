---
type: llm
focus: trace
weight: 1
---

Only the network boundary is faked, through the injected fetchImpl argument; fetchJsonWithRetry itself is the real function and global fetch is not patched
