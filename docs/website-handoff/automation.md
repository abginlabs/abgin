# Preparing a Website handoff

Core owns the documentation, examples, public metadata, and Changelog. The Website verifies those sources and builds its
own guides, previews and search index. The [handoff schema](handoff-schema.json) describes the portable manifest.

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
   pnpm handoff:prepare --mode documentation --approval candidate-0.1.0-documentation --candidate <zip> --out <new-directory>
   pnpm handoff:verify --approval candidate-0.1.0-documentation --candidate <zip> --artifact <directory>
   ```

The checked-in schema 1 record still rehearses the accepted 0.1.0 documentation revision. Reviewed maintenance can
travel with documentation from main. The artifact includes the exact maintenance scope and the Git proofs while the
Website snapshot includes the public source files. A version-specific branch is appropriate when main contains
framework changes incompatible with the intended package set. The manual workflow runs reviewed tooling from Core's
main branch and reads source objects from the approved revision.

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

The manual Core workflow checks its protected approval digest and verifies a documentation artifact. On a private Core
repository it can retain the verified files in a private Actions artifact for seven days. Configure protected environment
review and controlled storage with the repository maintainer before enabling hosted use. Archived builds need durable
access to the approved package bytes and their digests.

The workflow selects the download from the authenticated approval record. The original candidate uses
`ABGIN_CANDIDATE_ARCHIVE_URL`. Existing released contexts use `ABGIN_RELEASED_HANDOFF_URL` and the separate
protected publication digest. A successful documentation handoff prepares a verified update for an existing context.

The Website receiver will be reviewed separately. Use `pnpm handoff:dispatch --dry-run --payload <json>` to validate and
print the fixed dispatch request. The command performs no delivery.
