# Release procedure

Publish a GitHub Release after the G5 release gate passes and a maintainer authorizes the exact commit and
package versions. The [npm release workflow](../.github/workflows/npm-release.yml) uses that release's tag
to check CI, build the packages, and publish them. See the [quality strategy](spec/QUALITY_STRATEGY.md#g5-production-release-approval)
and [release-readiness summary](RELEASE_READINESS.md).

## Configure Trusted Publishing

After merging the workflow into `abginlabs/abgin`, use **Settings → Trusted Publisher → GitHub Actions** on
each of the thirteen npm package pages. Configure the following values for each package.

| Setting | Value |
|---|---|
| Organization or user | `abginlabs` |
| Repository | `abgin` |
| Workflow filename | `npm-release.yml` |
| Environment | `npm-release` |
| Allowed actions | **Allow npm publish** and **Allow npm dist-tag** |

Use the `npm-release` GitHub environment to authorize deployments from reviewed release tags. The publishing
job uses OIDC with `id-token: write` on a GitHub-hosted runner. An environment with required reviewers pauses
that job for review. Configure Trusted Publishing close to the next release because each configuration must
complete its first publish within two days. The source repository and npm packages must be public for
automatic provenance. Confirm maintainer 2FA and recovery access. See the [npm setup guide](https://docs.npmjs.com/trusted-publishers/#for-github-actions)
and [dist-tag permissions](https://docs.npmjs.com/trusted-publishers/#managing-dist-tags-with-trusted-publishing).

### A package that isn't on npm yet

npm sets up Trusted Publishing on a package's page, and a package gets its page with its first publish. Nine
packages are on npm since 0.3.0, and `@abgin/widgets` (D-115) and `@abgin/move` (D-116) since 0.5.0. `@abgin/taste`
(D-119) followed. `@abgin/mcp` (D-143) has its placeholder. A package added later needs a placeholder published by hand once, before the
first release that includes it. In an empty folder, write a `package.json` with its name, such as
`"name": "@abgin/create"`, and `"version": "0.0.0-placeholder.0"`, then run:

```sh
npm publish --access public --tag placeholder
```

Then configure Trusted Publishing on its page with the values above. The release workflow publishes the real version
and moves `latest` to it like the other packages.

## Prepare a version

Set the next version once from the repository root.

```sh
pnpm run release:version 0.10.0
```

The command updates all thirteen distribution manifests and the exact npm dependency pins in the example projects. It also
gives the version to every page in `docs/pages` that is new or changed since the last release
([the version of a page](pages/README.md#the-version-of-a-page)), and the version and the day to the
[changelog of the website](pages/README.md#the-changelog). Read `docs/pages/releases/<version>.ts` once more: its first
sentence is what people read about the version.
Commit these changes before creating the release tag. The workspace root, playground, and test fixtures use private
manifests. During `0.x`, use patch releases for backward-compatible fixes and minor releases for additions and approved
incompatible changes. At `1.0.0`, adopt the major/minor/patch rules for a stable public API. A public prerelease can use
a version such as `0.2.0-rc.1` and the `next` tag.
[Semantic Versioning](https://semver.org/)

Add a changelog entry for each user-visible change. Keep the release notes, including migration steps and known
limitations, in the tagged tree. Review the license and attribution, trademark wording, and access to
[private security reports](../SECURITY.md).

1. Run the required release checks on the exact commit, including the hosted CI matrix, browser tests, advisory
   audit, packed consumers, and the performance measurements required by the quality strategy.
2. Push an annotated Git tag for the approved commit. It needs no signature, but one that is there has to be valid.
   Its name must match the package version with a `v` prefix, for example `v0.1.1`. Verify that the tag resolves to
   the reviewed commit.
3. In GitHub, create a release for that tag and click **Publish release**. Mark a prerelease as a prerelease in
   GitHub. Its text is what `node tools/docs-pages.ts notes 0.10.0` prints, with a link to the release notes of the tag.
   [Managing GitHub releases](https://docs.github.com/en/repositories/releasing-projects-on-github/managing-releases-in-a-repository)

## Verify publication

The workflow requires a successful CI run triggered by a push to `main` for the exact tagged commit. It builds the
packages and checks their exports before handing the pnpm-packed tarballs to the publishing job. CI supplies the
test results. Packing with pnpm resolves workspace dependencies into published versions. The workflow publishes in
this order.

| Order | Package | Dependency relation |
|---|---|---|
| 1 | `@abgin/core` | Runtime dependency of UI and Glass |
| 2 | `@abgin/css` | Build input to standalone and Tailwind |
| 3 | `@abgin/ui` | Runs against the published core |
| 4 | `@abgin/glass` | Runs against the published core |
| 5 | `@abgin/styles` | The six styles' CSS and their engine, on the published core and CSS |
| 6 | `@abgin/widgets` | The widgets' CSS and scripts, on the published core |
| 7 | `@abgin/move` | The free-move engine and its parts, on the published core and UI |
| 8 | `@abgin/taste` | The tastes and the engine that puts them on, on the published core |
| 9 | `@abgin/tailwind` | Installs with the verified Tailwind peer |
| 10 | `@abgin/icons` | SVG rendering and icon set adapters |
| 11 | `@abgin/abgin` | Bundled standalone runtime and CSS |
| 12 | `@abgin/create` | The starters and the theme command, pinned to the versions above |
| 13 | `@abgin/mcp` | The server for AI assistants, with the documentation of this version in it |

The workflow publishes to `next` and waits for npm to serve each new version, up to 45 minutes for all of them. The
test install and the move to `latest` are tried again in that time too, since npm can be a moment behind itself.
It checks registry integrity against the packed files, installs the exact versions from npm, and promotes stable
releases to `latest` after verification. Prereleases use `next`.
Review the workflow results and registry tags before announcing the release. Retain the checked tarballs and
checksums with the release evidence and compare the npm provenance attestations with the tagged commit.

After a stable publication succeeds, the workflow sends its verified receipt to the Website. The Website builds
with the exact npm packages and the documentation from the commit of the tag. When its tests pass, it opens a pull
request and merges it by itself. If the message is lost, it finds the release within a day. Set up the two scoped App
environments once before the first linked release.
[Website synchronization setup](https://github.com/abginlabs/website/blob/main/docs/synchronization-setup.md#public-npm-releases)
[npm provenance verification](https://docs.npmjs.com/viewing-package-provenance/)

The workflow also lists the new version of `@abgin/mcp` in the [official MCP registry](https://registry.modelcontextprotocol.io),
where other lists of servers take their entries from. `packages/mcp/server.json` is what it shows. The name in it has to be the
`mcpName` of the package, and `release:version` keeps its version. It needs no key. If only this job fails, npm and the
Website are fine: rerun it alone. [How the registry works](https://modelcontextprotocol.io/registry/github-actions)

If publication is interrupted, rerun the workflow for the same tag. An existing version can be reused only when
its npm integrity matches the approved tarball. Inspect any mismatch before retrying or preparing a new version.

## Documentation deployment

Publish the versioned repository guides with the release commit. Verify the installation examples against the
public packages. Deploy the project website separately with exact released versions, verified asset paths,
and approved browser and accessibility statements.

Follow the [Website handoff guide](website-handoff/automation.md) for the applicable artifact contract before
preparing a Website handoff.

## Rollback and hotfixes

For a defective release, halt promotion and move affected `latest` tags to the last verified compatible set,
where one exists. Deprecate the defective version with a clear advisory, then issue a new patch release.
Preserve published version contents, tags, provenance, and the incident record. Consider unpublishing only for a
serious incident eligible under npm policy and with separate maintainer authorization.
[npm unpublish policy](https://docs.npmjs.com/policies/unpublish/)
