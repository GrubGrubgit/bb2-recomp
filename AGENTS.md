# BB2 maintainer instructions

Start each session in this device repository. Read [SPEC.md](SPEC.md), the latest entries in [CURRENT_TASK.md](CURRENT_TASK.md), and check the working tree before touching code. The device repo is authoritative; generator and workspace copies are release mirrors, not source of truth.

- Record new user requirements and corrections verbatim in the device work log before implementing them. Update the active requirements in SPEC.md in the same work item; mark superseded decisions instead of leaving conflicting instructions active.
- Maintain scope, priority, acceptance criteria, and remaining work. Mark uncertain or unrecovered details explicitly. Do not silently drop items or make the user repeat information already recorded.
- Before closing a task, record the tested build or commit, reproduction steps or evidence, limitations, and deployment status for each affected target. Keep implementation, test results, and publication distinct. Update docs alongside work, not as optional follow-up.
- Commit narrowly scoped changes; avoid unrelated edits. Never commit, upload, or distribute the ROM; never edit generated src/gen files. No generator-side development or single-player expansion. Keep release checks separate from development.
