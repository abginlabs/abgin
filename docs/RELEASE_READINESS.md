# Release readiness

The reviewed `0.1.0` development candidate completed independent implementation review through Phase 13, including
the corrected test reference for optical squircle rendering. The test samples native CSS corners at a higher
resolution and keeps the renderer and acceptance thresholds intact.

The seven public `0.1.0` packages were published manually. For subsequent releases, authorize the exact release
commit and package versions after reviewing the G5 evidence, then publish the GitHub Release to trigger the
[npm workflow](RELEASING.md).

Repository checks cover builds, package exports, declaration resolution, the API inventory, bundle budgets, and
packed examples. Desktop browser automation exercises Chrome, Edge, and Playwright Firefox, including accessibility
and rendering fallbacks. Use the [browser support policy](spec/RENDERING_STRATEGY.md#12-browser-support-policy) to
plan compatibility testing. Repository commands write verification reports to `artifacts/verification/`.

## Outstanding release gates

| Gate | Evidence required |
| --- | --- |
| Browser coverage | Test the current and previous genuine macOS Safari majors and complete the outstanding Chrome, Edge, and Firefox versions in the supported desktop matrix. Verify Standard, CSS Glass, and eligible optical paths. |
| Physical devices | Test iPhone and iPad Safari and Android Chrome in portrait and landscape. Check overlays, scrolling, on-screen keyboards, safe areas, touch targets, and alternatives to gestures. |
| Accessibility and direction | Test NVDA with Chrome and Firefox, VoiceOver with macOS and iOS Safari, and TalkBack with Android Chrome. Verify names and states, validation, dialog focus and restoration, and toast announcements. Complete manual keyboard, zoom, contrast, preferences, mixed-direction, and integration checks. WCAG 2.2 AA remains the audit target. |
| Reference-device performance | Measure displayed low-, mid-, and high-class reference devices, including startup, interaction latency, frame timing, idle work, sustained video, retained resources, and power where measurable. |
| Hosted CI | Record the hosted verification matrix and browser job results for the exact reviewed candidate SHA. |
| npm ownership and provenance | Confirm publishing and recovery access for all eight `@abgin` packages (`@abgin/create` needs a [placeholder publish](RELEASING.md#a-package-that-isnt-on-npm-yet) first), maintainer two-factor authentication, and Trusted Publishing permission for the release workflow. Verify the resulting provenance on npm. |
| Licensing and identity | Approve copyright attribution and documentation licensing. Record the browser test media's origin and complete the trademark review. |
| Private security reporting | Verify that the documented reporting channel receives private reports and is accessible to maintainers. |
| Release decision | Independently review the candidate evidence, close the mandatory [G5 criteria](spec/QUALITY_STRATEGY.md#g5-production-release-approval) or document approved exceptions, and record separate authorization for the exact commit and package versions. |

Use the built candidate and packed examples for manual checks. Record the operating system, browser version, device
and input hardware, assistive technology version, appearance, theme, direction, scenario, outcome, and evidence.
Follow the [release procedure](RELEASING.md) for approved publication, package integrity and provenance verification,
and post-publication npm and CDN checks.
