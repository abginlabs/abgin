# Abgin 0.1.0 candidate release notes

Abgin 0.1.0 is a pre-release candidate. Use a repository build to try it. The
[release-readiness summary](RELEASE_READINESS.md) tracks approval for public distribution.

Abgin provides 31 components with Standard styles, Light and Dark themes, right-to-left layouts, and optional behaviors for
navigation and overlays. Load a single stylesheet for the complete library or import individual component styles. Optional
Glass uses the same markup. Its CSS material works without JavaScript, and eligible assets can use an on-demand WebGL 2 renderer.

The candidate comprises `abgin`, `@abgin/core`, `@abgin/css`, `@abgin/ui`, `@abgin/glass`, and `@abgin/tailwind`.
Use the [installation guide](INSTALLATION.md) to choose a package and the [example projects](../examples/README.md) for
working integrations. Review the [outstanding browser and accessibility checks](RELEASE_READINESS.md#outstanding-release-gates)
when deciding which configurations to test in an application. WCAG 2.2 AA is the audit target.

This is the first release candidate. Projects using development builds should use the documented export paths and component
classes, replace deep source imports, and rerun build, interaction, and visual tests before switching to release artifacts.
