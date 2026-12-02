# Preparing a Website handoff

Core owns the documentation, examples, public metadata, and Changelog. The Website verifies those sources and builds its
own guides, previews and search index. The [handoff schema](handoff-schema.json) describes the portable manifest.

## Approved candidate baseline

The official source and receiver are [Core](https://github.com/abginlabs/abgin) and
[Website](https://github.com/abginlabs/website). Their histories begin with new repository roots. Keep the earlier
candidate and approval record with their original commit, tree and archive digests.

Seal a private candidate from an exact reviewed Core commit. Its candidate ID, both repository IDs, package and
documentation source identities, and all six archive digests are recorded in `candidate-baseline.json`. The initial
documentation uses the same commit and tree as the packages. Independently review and approve the resulting ZIP digest
before adopting it in the Website. An isolated rehearsal archive is marked `rehearsal` and the normal handoff command
requires an `official` archive. The private candidate keeps its publication guard.

## Documentation updates

1. Review the Markdown and examples against the exact packages of the existing Website context. Commit the approved
   sources and capture the documentation commit, tree, predecessor, and exact changed public paths.
2. Record those identities and the unchanged package set in a reviewed record under `docs/website-handoff/approvals/`.
   Keep the approved record SHA-256 in the Core `website-handoff` environment. Prepare approval records after their
   source commits exist. The workflow loads the record from its reviewed checkout.
3. Use schema 2 to include intervening reviewed maintenance. Give each maintenance path three entries named
   `package`, `previous`, and `proposed`, each with its Git blob ID and file mode. Use `null` on a side where the path
   is absent. Carry previously reviewed identities forward. Review a new entry whenever its bytes or mode change.
   The record's `changedPaths` covers the public documentation changes. The verifier derives both sets from Git.
4. Set `ABGIN_HANDOFF_APPROVAL_SHA256` to the independently approved review record digest. For the private candidate,
   prepare and verify using the original approved ZIP.

   ```sh
   pnpm handoff:prepare --mode documentation --approval <review-id> --candidate <zip> --out <new-directory>
   pnpm handoff:verify --approval <review-id> --candidate <zip> --artifact <directory>
   ```

The checked-in original schema 1 approval is historical evidence. Create a separate official approval for the new
baseline. The handoff parser accepts the official repository pair, and the approved ZIP digest binds the candidate ID
and numeric repository IDs. Reviewed maintenance can travel with documentation from main. The artifact includes the
exact maintenance scope and Git proofs while the Website snapshot includes the public source files. A version-specific
branch is appropriate when main contains framework changes incompatible with the intended package set. The manual
workflow runs reviewed tooling from Core's main branch and reads source objects from the approved revision.

The verifier checks both ends of a Changelog change and preserves published and candidate sections. Documentation-only
edits may update Unreleased. Repeating the same successful preparation reuses the verified directory. Use distinct
destinations for separate handoffs.

## Documentation for a published version

Use the existing Website context ID, independent of its Website lifecycle status. An archived stable release still uses
its original stable publication identity. Schema 2 uses the `npm-exact` package reference and
`originalPublication.sha256` for the retained ZIP digest. Copy the original six archive digests and package source
identity into the new documentation approval. Record the latest approved documentation predecessor for that context.

The retained ZIP contains the original verified release `website-handoff.json`, its `release-evidence.json`, the six
exact archives under `package-candidates/`, and `context-binding.json`. Have the context binding independently
reviewed with those files. It contains `schemaVersion: 1`, the existing Website `contextId`, and
`releaseManifestSha256`, the SHA-256 of the original manifest bytes.

Set `ABGIN_HANDOFF_PUBLICATION_SHA256` to the independently approved outer ZIP digest. Keep that pin separate from
the new documentation approval. The existing context can be updated after registry tags advance. Its original release
tag, publication date, source revision and archive identities are carried forward.

```sh
pnpm handoff:prepare --mode documentation --approval <id> --retained <zip> --out <new-directory>
pnpm handoff:verify --approval <id> --retained <zip> --artifact <directory>
```

Both ZIP inputs use system `tar.exe` on Windows and `unzip` on Linux and macOS.

## Framework releases

Complete the [existing release procedure](../RELEASING.md), including the exact G5 approval, verified tag, complete
coordinated publication, and provenance checks. Release-mode verification accepts separately authorized publication
evidence for the exact release and all six archives. Its local synthetic rehearsal currently exercises stable and prerelease
evidence. The hosted release path awaits a reviewed read-only evidence adapter and a real approved release.

## Artifact delivery

The Core preparation workflow requires a protected approval digest and an exact private asset reference. It retrieves
the approved package input with a scoped Artifact Reader token, verifies the handoff, and stores the resulting ZIP
with a scoped Artifact Writer token. The protected environments enable each operation explicitly.

To prepare a candidate documentation approval from exact reviewed Git objects, run the following command and review
the resulting file. Add `--previous <revision>` after the initial update. Authorizing the digest is a separate review.

```sh
node tools/website-handoff/prepare-sync-approval.mjs --archive <candidate-zip> --sha256 <approved-sha256> \
  --proposed <revision> --review <review-reference> --out <new-approval-json>
```

After the preparation run succeeds, use `private-sync.mjs review-handoff` to assemble the dispatch and trust
inputs. Review the successful run, immutable revision, asset ID and digests before configuring protected input
values. The separate notification workflow rechecks those identities before dispatching to the Website.
Use `private-sync.mjs dry-run --payload <dispatch-json>` to inspect the request offline.

The Website receiver requires an independently reviewed immutable Core verifier. See the activation guide for the
environment inputs and the steps for reviewing the Website proposal before delivery.
