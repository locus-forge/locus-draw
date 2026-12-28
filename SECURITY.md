# Security

Use the repository's Security tab and private reporting when available. If it
is unavailable, ask a maintainer for a private channel. Ordinary bugs belong
in [GitHub issues](https://github.com/locus-forge/locus-draw/issues).

## Diagram inputs

JavaScript modules and TypeScript files execute as local code. Review a
diagram script and its imports before running it. Keep untrusted input in
data files and validate the data before building a scene.

The standalone renderer serves its prebuilt page on loopback and opens a
separate Chromium profile. Keep the input directory stable during a build.

## Release checks

CI scans source history, the checked-out tree and the unpacked npm candidate
for secrets with Gitleaks. It installs the candidate in a clean production
consumer and saves the `npm audit --omit=dev` report for that installation.
Review the reported dependency tree alongside the renderer and layout code
bundled into the export page. Its third-party notices ship in
`dist/standalone-client/THIRD_PARTY_NOTICES.md`.
