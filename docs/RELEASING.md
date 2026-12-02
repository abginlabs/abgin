# Release procedure

Use this procedure after the G5 release gate passes and a maintainer authorizes publication of the exact candidate.
The six `0.1.0` packages remain private until approval. See the
[quality strategy](spec/QUALITY_STRATEGY.md#g5-production-release-approval) and the
[release-readiness summary](RELEASE_READINESS.md).

## Versions and changes

Release the six packages together at `0.1.0`. During `0.x`, use patch releases for backward-compatible fixes
and minor releases for additions and approved incompatible changes. List migration steps for changes to documented
exports, types, component classes, configuration attributes, tokens, or behavior. At `1.0.0`, adopt the
major/minor/patch rules for a stable public API. An optional public prerelease uses a separate version such as
`0.2.0-rc.1` and the `next` npm tag. [Semantic Versioning](https://semver.org/)

Add a changelog entry to `CHANGELOG.md` for each user-visible change. Assemble the release notes from the
reviewed entries and include compatibility changes, migration steps, and known limitations. Keep the changelog in
the tagged tree. Record the release commit, package versions, and checksums with the release evidence.

## Maintainer prerequisites

- Confirm write and recovery access to `@abgin` and the publishing account for the separate unscoped `abgin`
  package. Verify availability again close to publication. Require two-factor authentication for maintainers.
  [npm scopes](https://docs.npmjs.com/about-scopes/) and [npm publishing 2FA](https://docs.npmjs.com/requiring-2fa-for-package-publishing-and-settings-modification/)
- Approve the copyright attribution, documentation license, brand wording, and trademark review. Confirm a working
  channel for [private security reports](../SECURITY.md).
- Confirm GitHub access and visibility for `abginlabs/abgin`. npm requires a public source repository for the
  GitHub Actions provenance path. Obtain separate maintainer authorization for any visibility or settings change.
  [npm trusted publishing](https://docs.npmjs.com/trusted-publishers/)
- Approve the release commit and reviewed package versions. Remove the publication guard only for the six
  manifests in that approved commit. Update the expected publication state in the export check for those
  manifests and their tarballs. Keep the workspace, playground, and fixture packages private.

## Build and approval workflow

Use a separate, manually dispatched release workflow once the maintainer approves its configuration. Protect it
with a GitHub environment and an independent reviewer. Check out the approved commit by SHA. Pin actions to
commit SHAs, the Node and npm versions to a supported combination, and pnpm to the version in `packageManager`.

1. Run `pnpm install --frozen-lockfile`, `pnpm run verify`, `pnpm run test:browser`, and the official npm advisory
   audit. Run the packed consumers with `pnpm exec node tools/consumers.ts` and the performance suite in an
   isolated measurement window. Produce each tarball with pnpm so its `workspace:` ranges resolve to
   registry-compatible versions.
2. Record SHA-256 and SHA-512 for each tarball. Retain the exact tested files in the approved build and match
   their hashes before each upload. Use the standalone distribution manifest to verify its individual files.
3. Verify the signed, annotated `v0.1.0` Git tag resolves to that commit before making the tag public. Use a
   new tag for subsequent versions.
4. Configure npm's trusted publisher per package for the exact organization or user, repository, workflow filename,
   and environment. Give the protected job `id-token: write` and read-only access to repository contents. If npm
   needs a package record before trusted publishing can be configured, approve the bootstrap plan separately.
   Staging a new name creates a public placeholder, so it falls within publication authorization. If the approved
   bootstrap cannot preserve provenance for the first real version, hold the release until that requirement is resolved.
   [npm trusted publishing](https://docs.npmjs.com/trusted-publishers/) and [npm staged publishing](https://docs.npmjs.com/staged-publishing/)
5. Publish the reviewed tarballs under `next`, with public access for the scoped packages. Use staged publish and
   a maintainer's 2FA approval where configured. Reserve registry credentials for the protected publishing job
   through OIDC. Verify the SHA-512 digest from npm `dist.integrity` against the retained tarball, verify provenance
   with `npm audit signatures` from a clean install, and compare the attested source SHA to the release commit.
   [npm dist-tags](https://docs.npmjs.com/adding-dist-tags-to-packages/) and [npm provenance verification](https://docs.npmjs.com/viewing-package-provenance/)

Publish in this order and confirm each version resolves before proceeding to its dependents.

| Order | Package | Dependency relation |
| --- | --- | --- |
| 1 | `@abgin/core` | Runtime dependency of UI and Glass |
| 2 | `@abgin/css` | Build input to standalone and Tailwind |
| 3 | `@abgin/ui` | Runs against the published core |
| 4 | `@abgin/glass` | Runs against the published core |
| 5 | `@abgin/tailwind` | Installs with the verified Tailwind peer |
| 6 | `abgin` | Contains the bundled standalone runtime and CSS |

Once all six versions are available and verified, rerun registry-based smoke installs, promote the versions to
`latest`, and verify all dist-tags. If promotion is interrupted, stop the rollout and check every package's
version and dependency before resuming. Publish a GitHub release using the verified tag, release notes, and
checksum list. Include the matching standalone artifact only if it is part of the approved release.
[GitHub releases](https://docs.github.com/en/repositories/releasing-projects-on-github/managing-releases-in-a-repository)

## Documentation deployment

Publish the versioned repository guides with the release commit. Verify the installation examples against the
public packages before announcing the release. Deploy the project website separately with exact released
versions, verified asset paths, and approved browser and accessibility statements.

For the Website handoff, retain the exact approved archives and verify all six packages, release tags, and provenance
before preparing a release artifact. Follow the [Website handoff guide](website-handoff/automation.md) for the artifact
contract and the current release rehearsal. Publication and the G5 decision continue through the procedure above.

## Rollback and hotfixes

For a defective release, halt promotion and move affected `latest` tags to the last verified compatible set,
where one exists. A first release has no previous `latest` version. Deprecate the defective version with a
clear advisory, then issue a new patch version through the same verification and approval workflow. Preserve
published version contents, tags, provenance, and the incident record. Consider unpublishing only for a serious
incident eligible under npm policy and with separate maintainer authorization.
[npm unpublish policy](https://docs.npmjs.com/policies/unpublish/)
