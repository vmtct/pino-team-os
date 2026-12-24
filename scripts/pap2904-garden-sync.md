# Sky Garden on Staging

PAP-2904 Sky Garden under PAP-8 Pinoria World. The Core contracts are unchanged. Team exposes the private HO World binding only at the Staging HO host. No browser route is required on BO or TOS. Do not copy session data into scripts, files or logs.

## Read and reconcile

Use the reviewed module scripts/pap2904-garden-sync.mjs in the same-origin, signed-in Founder HO context. Use the existing authorized operator harness to call gardenClient().pull(worldIds). Pass only verified World IDs needing template readback. An empty list skips templates. Save the resulting object as a private Staging JSON snapshot. Keep the snapshot with its matching Studio patch.

The API prefix is /api/ho/pinoria/garden/. All calls require the Founder session. Reads require pinoria.world.view, writes require pinoria.world.manage. Core validates Founder again. Non-GET requests use same-origin JSON. Writes require Idempotency-Key and reason.

| Target | Method | Meaning |
| --- | --- | --- |
| items or roots | GET | First 100 latest records |
| items or roots | POST with after only | Next page using item_key for items or item_id for roots |
| items or roots | POST with key, kind, name, config, reason | Create a draft |
| items/{id} or roots/{id} | GET or PATCH | Read latest or update draft with expected version, name, config and reason |
| items/{id} or roots/{id} plus /publish or /retire | POST | Explicit lifecycle operation with expected version and reason. Outside the automatic sync flow |
| templates/{worldId} | GET or POST | Read activation or explicitly activate a fixed 4×5 World template with worldVersion and reason |

## Studio handoff

Use studioFiles(bundle) to split the complete snapshot. Keep garden.json for reconciliation. plants.json is the plant subset for inspection. Use inventory.json for Inventory Studio only after verifying the complete Garden subset, pending local edits and a local backup. The importer replaces Garden records. It preserves unrelated wardrobe items. Never infer a sale price from a draft. Garden IDs are Core UUIDs. Do not join local art by name.

Only LAYOUT roots containing pinoria.visual/2 emit visual files. Select the exact region, lifecycle state and revision. Use the native Garden Studio importer and check the media manifest before separate save confirmation. A template activation contains no visual content. Do not replace absent art, layout, harvest settings or balance with demo data.

## Draft workflow

Use previewPatch(bundle, patch) for metadata changes. Compare every row to a fresh pull. For a reviewed Visual V2 layout use the same root identity and revision with its validated config. Use gardenClient().saveDraft(domain, draft, reason, requestKey) for a single approved draft in the same Founder context. For creation omit id and version. Use a stable unique operation key. Resolve seed crop references against the destination UUID before submitting. No automatic publication, retirement or migration.

Readback checks the returned record ID, revision ID, version, state, name, kind, key and config. On a conflict, loss of response or mismatch stop and reconcile the exact record and receipt before another write. The API returns latest revisions only. Do not treat a draft as live or assume a transactional snapshot across pages. Repeat the pull and compare before importing a changing catalog.

## Verification

Run node --import tsx --test lib/ho-garden-handler.test.ts lib/ho-world-handler.test.ts lib/host-boundary.test.ts scripts/pap2904-garden-sync.test.mjs. After authorized Staging deployment, verify the serving revision, Founder read, Manager and Staff denial, one isolated approved synthetic draft and its exact readback. Confirm the two native Studio imports without replacing operational data. This catalog has no Center selector. Center-scoped runtime tests belong to the BO/TOS slices.

## S3.1 exchange

Use previewSnapshot(bundle, snapshot) on a Garden-only Inventory snapshot, or previewPatch(bundle, patch) on local changes. A new local key must be unique, revision 1 and free of UUID collisions. Confirm the destination before any create. Unrecognized edits and mixed wardrobe exports stop the plan. Preserve Core UUIDs in the reconciliation bundle. Imported snapshots carry the local ID and current revision. Review prices from Shop and visual references before saving. Refresh after each write. No automatic deletes.

For Visual or Harvest V2, select the exact LAYOUT root and call layoutDraft(root, visual). The projected config carries numeric capacity 4 by 5 and a complete studioVisual document. Missing nested settings are retained on a partial overlay. Use explicit null for intentional clearing where the Studio accepts it. Validate the result in Studio and compare with the source before publication. Templates are separate. A draft alone does not activate any World.

Use attachStudioDocument(layout, kind, json) and restoreStudioDocument(layout, kind) for metadata, project, master or playlist on an already normalized layout. Only attach approved non-sensitive Studio assets. No automatic media upload. These operations archive a document without applying it to gameplay. The document cap is 8 MiB uncompressed and 48000 bytes compressed. Total config must fit Core's 65536 character limit and the 96 KiB HO request. Reject oversized backups intact and retain the source locally. Do not truncate, publish unreviewed drafts or overwrite unrelated records.
