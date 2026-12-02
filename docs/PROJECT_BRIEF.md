# Abgin Project Brief

Abgin is a framework-independent web UI library for websites and applications. See the
[architecture](spec/ARCHITECTURE.md) for package and runtime boundaries, the
[roadmap](ROADMAP.md) for project status, and the [contribution guide](../CONTRIBUTING.md) for development.

## Vision

Standard provides a complete set of components, themes, layouts, and interaction patterns. Glass adds optional
translucent materials and optical effects. Both appearances use the same HTML and classes, so a page can
switch to Glass without rewriting its components.

## Target developers

Abgin works with plain HTML, JavaScript, and TypeScript. Server-rendered applications can use classes in
Blade, Livewire, Django, or other templates. React and Vue can mount the optional behaviors through their
existing lifecycle APIs. See the [working examples](../examples/README.md).

## Product boundaries

Abgin provides design tokens, themes, UI components, interaction behaviors, and optional Glass rendering.
The same system is available as modular packages, standalone CSS and JavaScript, and a Tailwind CSS 4 plugin.
Applications own routing, data fetching, and state management.

## Design principles

1. **Standard first.** Every component has Standard styles. Native HTML covers ordinary interactions, and
   JavaScript adds behaviors where needed.
2. **One markup, two appearances.** Base classes and modifiers such as `btn btn-primary btn-lg` stay the same
   in Standard and Glass.
3. **Independent settings.** Appearance, theme, direction, and quality are separate. Values can be inherited
   and overridden for a subtree or component.
4. **Modular distribution.** Applications can import individual styles and behaviors. Standard-only builds
   exclude the rendering engine. Glass loads its engine and WebGL 2 backend on demand.
5. **On-demand rendering.** The engine draws only while a visible surface needs an update. Ineligible
   surfaces use the CSS material.
6. **Direction and accessibility.** Components use logical layout, native semantics, visible focus, and
   keyboard patterns. Glass respects user preferences for transparency, contrast, and motion.
7. **Measured support.** Refer to the [quality strategy](spec/QUALITY_STRATEGY.md) for test requirements and
   the [release-readiness summary](RELEASE_READINESS.md) for outstanding verification.

## Differentiators

Glass pairs a CSS material with an optional renderer for eligible declared image, video, and canvas sources.
The renderer supports refraction, highlights, adaptive tint, spring motion, and surface morphing and merging.
Ordinary component styling and behavior remain independent of those capabilities.

## Independence from Apple

Abgin is an independent project. Its optional Glass appearance takes inspiration from publicly documented
Apple design principles. The implementation uses Abgin's own rendering code and assets. See the
[design reference](spec/DESIGN_REFERENCE.md#6-intellectual-property) for attribution and asset boundaries.
