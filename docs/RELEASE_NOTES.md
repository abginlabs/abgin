# Abgin 0.1.1 release notes

Abgin 0.1.1 prepares GitHub Releases to publish all seven npm packages through Trusted Publishing.
The standalone package in this repository uses its published npm name, `@abgin/abgin`.

Abgin provides 31 components with Standard styles, Light and Dark themes, right-to-left layouts, and optional behaviors for
navigation and overlays. Load a single stylesheet for the complete library or import individual component styles. Optional
Glass uses the same markup. Its CSS material works without JavaScript, and eligible assets can use an on-demand WebGL 2 renderer.

The distribution comprises `@abgin/abgin`, `@abgin/core`, `@abgin/css`, `@abgin/ui`, `@abgin/glass`,
`@abgin/icons`, and `@abgin/tailwind`.
Use the [installation guide](INSTALLATION.md) to choose a package and the [example projects](../examples/README.md) for
working integrations. Review the [outstanding browser and accessibility checks](RELEASE_READINESS.md#outstanding-release-gates)
when deciding which configurations to test in an application. WCAG 2.2 AA is the audit target.

Projects migrating from a development build with the `abgin` package name should update its dependency and package
imports to `@abgin/abgin`. Use the documented export paths and rerun build, interaction, and visual tests before
switching to release artifacts.
