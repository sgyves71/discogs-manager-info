# DiscKeeper documentation

Start with the [phone demo](https://sgyves71.github.io/discogs-manager-info/#scan-demo) to see a collector scan, price and play a CD. The [architecture guide](architecture.md) follows the same workflow through the browser, Express API and SQLite database.

## Review the three QA demos

| Demo | What it proves | Evidence |
| --- | --- | --- |
| [1. Catalog integrity](demo-one.md) | A second save of the same pressing returns HTTP 409. A fresh catalog read confirms one entry with the original edits. | [Playwright test](../e2e/tests/stage-demo-one.spec.ts) |
| [2. Discogs sync recovery](demo-two.md) | A simulated timeout leaves the entry marked as failed. A retry syncs that same entry, and another sync adds nothing. | [Playwright test](../e2e/tests/stage-demo-two.spec.ts) |
| [3. Regression and repair](demo-three.md) | Removing the duplicate guard caused Demo 1 to fail. Restoring it made the unchanged test pass. | [Engineering report](demo-three-engineering.md) · [Leadership digest](demo-three-leadership.md) |

The phone video is a product walkthrough. Demos 1 and 2 are automated tests that run in isolated Stage environments. Demo 3 is a completed case study using those tests. The engineering report and leadership digest are snapshots from before [PR #6 merged](https://github.com/sgyves71/discogs-manager-info/pull/6). Their review recommendations describe that point in time.

## Run the tests

Use the [Docker commands](../README.md#run-the-tests-with-docker) for an offline run or the [Playwright runbook](../e2e/README.md) for local Stage. For hosted results, open a recent [Docker Stage run](https://github.com/sgyves71/discogs-manager-info/actions/workflows/docker-stage.yml), download `docker-stage-diagnostics` and open `test-inventory.html`. GitHub retains artifacts for seven days.

## Develop and deploy

- [Frontend guide](../frontend/src/ARCHITECTURE.md) maps the React features and controllers.
- [Development and release workflow](development-and-release-workflow.md) covers local development, optional live Discogs checks, backups and releases.
- [Local IIS deployment](local-iis-deployment.md) covers the private Windows installation.

[Historical project notes](project-notes.md) record earlier design decisions. Use the architecture guide and runbooks above for current behavior.
