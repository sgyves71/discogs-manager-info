# Demo 2: Discogs sync recovery

[Documentation guide](README.md) · [Playwright test](../e2e/tests/stage-demo-two.spec.ts) · [Windows CI evidence](https://github.com/sgyves71/discogs-manager-info/actions/runs/52680796678/job/163034133050)

**What happens when a sync times out?** The collector needs to know which release failed and whether retrying will add a duplicate. This test follows one catalog entry through failure, recovery and a third sync.

## What the test verifies

Stage starts with two synthetic releases. The test adds release `900199` and records its local catalog ID. The [synthetic Discogs client](../backend/src/discogs-collection-client.ts) times out on the first attempt to add that release, before writing it to the simulated collection.

| Step | Expected result |
| --- | --- |
| Start the sync through the API | HTTP 202 accepts the request. When the job finishes, two releases were added and one remains pending. A catalog read confirms the original entry is marked `FAILED`, with no collection instance ID or sync timestamp. |
| Retry from **Music Library** | The browser shows the timeout and offers **Retry Discogs Sync**. After confirmation, the warning clears. One release was added, two were already present and none failed. |
| Read the catalog again | The same local ID and Discogs release ID now have status `SYNCED`, a collection instance ID and a timestamp. No work remains pending. |
| Sync once more | All three releases are already present. The job adds zero copies and the same entry now reads `ALREADY_IN_COLLECTION`. |

The test removes its temporary entry afterward. It covers a timeout **before** the remote write. It does not simulate a lost response after Discogs has already accepted a write.

## Run it

From the repository root, build the image using the [Docker setup](../README.md#run-the-tests-with-docker). Then run the demo in a fresh container.

```sh
docker run --rm --init --network none discogs-stage stage-demo-two.spec.ts
```

For a local Windows run, complete the [one-time setup](../e2e/README.md#one-time-setup), start [Stage](../e2e/README.md#run) and use the [Demo 2 command](../e2e/README.md#demo-2-discogs-sync-recovery). Restart and reseed between runs. The simulated collection and one-time timeout live in the backend process.

## Where to go next

[Demo 1](demo-one.md) checks duplicate catalog saves. [Demo 3](demo-three.md) shows what happened when that protection was deliberately removed while the sync test continued to pass.
