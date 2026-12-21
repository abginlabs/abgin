# Contributing to Abgin

Use the [architecture guide](docs/spec/ARCHITECTURE.md) to find the right package and the
[component standard](docs/spec/COMPONENT_STANDARD.md) to check markup and behavior contracts. The
[roadmap](docs/ROADMAP.md) lists open release work. The [decision record](docs/DECISIONS.md) explains the design trade-offs.

## Local development

Use Node.js 24.15 or later and the pnpm version in `package.json`. Run the following commands from the repository root.

```sh
pnpm install --frozen-lockfile
pnpm run verify
pnpm run browsers:install
pnpm run test:browser
```

Local browser tests also require Chrome and Edge. Run `pnpm run dev` to inspect the reference pages. Browser automation uses
the project-local Firefox binary. Visual baselines are compared on Windows. Include the browser version, operating system,
appearance, theme, direction, reproduction steps, and relevant output when reporting a problem.

## Writing and code quality

Use plain, professional English in documentation, public APIs, examples, interface text, errors, diagnostics, and release
notes. Explain what developers need to know, why it matters, and what to do next. Describe shipped behavior in the present
tense, label proposals clearly, and leave out internal milestones, repeated explanations, and unsupported claims.

Use meaningful names and focused functions. Prefer semantic HTML, CSS, and native browser APIs where they fit. Reuse
existing patterns, make resource ownership and failure handling explicit, and comment on decisions that need context.
Preserve working public APIs and algorithms unless the change addresses a concrete problem. Apply the same standards to
Abgin's documentation website and its maintenance tools.

Anything that changes how a component looks or how things are grouped follows the
[grouping and emphasis rules](AGENTS.md#grouping-and-emphasis-rules-gestalt). They are written for AI agents and hold for
everyone.

## Changes and review

When a public component, class, token, API, or behavior changes, update the corresponding documentation, metadata,
examples, and Changelog entries where they apply. Keep these changes with the implementation so reviewers can verify
the public contract together.

The [Website handoff guide](docs/website-handoff/automation.md) explains how to prepare a reviewed documentation-only
handoff against the existing framework packages. Framework releases follow the [release procedure](docs/RELEASING.md).

The framework repository owns reusable UI, tokens, rendering, package distribution, tests, and public metadata. It also
owns the technical, installation, component, and migration documentation, runnable examples, and changelog source.
The Website repository owns its application, documentation layouts, navigation, search, version and changelog presentation,
site pages, SEO, visual design, hosting, and deployment. See the [documentation source inventory](docs/website-handoff/documentation-source-inventory.md)
and [Website consumption guide](docs/website-handoff/documentation-consumption-guide.md).

- For a component change, update its metadata and reference page when the public contract changes. Reuse the same markup
  in Standard and Glass. Check keyboard use, focus, RTL/LTR, and narrow layouts.
- Keep runtime imports inside the documented package boundaries. Verify optional Glass calls and lazy imports with the
  size fixtures and the packed example applications when changing distribution code.
- Add regression coverage for the behavior the change fixes and run the corresponding checks. Include the checks and any
  environment limitations in the review notes. Visual baseline and bundle-budget changes require review.
- When deliberately changing the public API, review the inventory diff produced by `pnpm run check:api --write` and document
  any breaking change, deprecation, and migration in the changelog.
- Record user-facing changes in the Unreleased section of the [changelog](CHANGELOG.md). In the review, describe the
  change and how to reproduce it. List the checks you ran and explain any checks you could not run.
- Keep credentials and machine-specific settings out of source changes and review attachments. Package boundary, export,
  bundle-size, and packed-consumer reports are generated under `artifacts/verification/`.

Use the [security reporting policy](SECURITY.md) for suspected vulnerabilities. See the [license](LICENSE) for code licensing.
