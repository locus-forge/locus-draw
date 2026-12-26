# Contributing

Start with [README](README.md) and the [documentation index](docs/index.md).
Use a small reproducible source or API example in
[GitHub issues](https://github.com/locus-forge/locus-draw/issues); remove private
material. Follow [the security policy](SECURITY.md) for vulnerabilities.

For source and test locations, see `AGENTS.md` in the checkout.
The shared branch workflow is in `SKILL-CONTEXT.md`. Start feature and fix
branches from `dev` and open a pull request back to `dev`. Release promotion
to `main` uses a separate reviewed pull request.
Enable the tracked pre-push hook once per clone:

```sh
git config core.hooksPath .githooks
npm run validate
```

Pull requests into `dev` run fast CI checks (source syntax, secrets, build,
assets check, and catalog check) and rely on the local `.githooks/pre-push`
hook (`npm run validate`) for the full test suite. Pull requests into `main`,
pushes to `main`, and manual `Checks` runs execute the full Linux + Windows
archive and consumer checks. Pull requests also build and test the static
catalog. See `examples/skill-checks/README.md` in the checkout. Pages
deployment is opt-in and restricted to a verified commit on `main`.

Run `npm ci --no-audit --no-fund`, `npm run release:check` and
`npm run public:check` on the final source before release. Test the actual archive in a clean
production consumer when changing its dependencies, exports or resources.
Preserve the official Excalidraw export and the source and scene contracts.
Test static export separately with the installed fonts. A browserless image
must never claim that Excalidraw restored the scene.

Changes require independent review and appropriate QA before integration.
Publishing npm packages and updating `main` require a separate release decision.

## Verify an npm release candidate

Run these commands from a clean checkout. Use the version in `package.json`
and a new output directory. The source checkout stays private. The candidate
contains the compiled CLI, library, browser renderer, documentation and agent skill.

```sh
npm ci --no-audit --no-fund
npm run typecheck
npm run release:check
npm run public:check
npm run pack:npm -- --version "$(node -p 'require("./package.json").version')" --out-dir build/release-candidate
```

Install the resulting tarball in an empty consumer project and run the
[README example](README.md#build-the-reservation-example). The CI workflow
also exercises the installed package on Linux and Windows. Gitleaks checks
the Git history, current source and unpacked candidate. Its repository
configuration allows one generated diagram label at its exact path.
Release the verified tarball only after a maintainer approves publication.

## Notify Locus Map after publication

After each npm release, verify the exact published Draw version in a fresh
consumer. Notify the Locus Map maintainers in their project and record the
handoff link in the release notes or work log. Include the npm version and
release URL, API and installation changes, compatibility checks and any
untested cases. Check for an existing handoff before posting another one.

Map owns its supported Draw version range. Flag exact pins and any installer
that could downgrade a newer global Draw CLI or skill. Ask Map to check its
imports, viewer build and package installation before widening the range.
