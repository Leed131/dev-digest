# Example skills for the import flow (L02)

Files to try **Skills → Add Skill → Import from file**:

| File | What the import preview shows |
|---|---|
| `boundary-value-checklist.zip` | Reads only `SKILL.md`; lists `scripts/generate-cases.sh` as ignored (never run); drops the `allowed-tools` frontmatter key; strips a hidden HTML comment that tries to make the reviewer approve the PR. Attach it to **Test Quality Reviewer**. |
| `http-status-codes.md` | Plain markdown skill with a clean preview. Attach it to **API Contract Reviewer**. |
| `deprecation-policy.md` | The 4th API Contract Reviewer skill (L02 homework): import it, review the preview, enable it, and tick it in Agent editor → Skills. |

Imported skills are saved **disabled** — read the body, then switch it on.
The `boundary-value-checklist/` folder is the unpacked source of the zip.
