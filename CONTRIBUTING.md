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
archive and consumer checks.

Run `npm ci --no-audit --no-fund`, `npm run release:check` and
`npm run public:check` on the final source before release. Test the actual archive in a clean
production consumer when changing its dependencies, exports or resources.
Keep the official renderer and the source/scene contracts. New rendering engines,
server accounts and automatic architecture inference are outside this product.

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
npm run pack:npm -- --version 0.4.0 --out-dir build/release-candidate
```

Install the resulting tarball in an empty consumer project and run the
[README example](README.md#build-the-reservation-example). The CI workflow
also exercises the installed package on Linux and Windows. Gitleaks checks
the Git history, current source and unpacked candidate. Its repository
configuration allows one generated diagram label at its exact path.
Release the verified tarball only after a maintainer approves publication.
