# Contributing to RoPanel

A reproducible bug report, a clearer translation or a small fix to a desktop workflow makes a useful first contribution.

## Before you start

Search existing issues for the same behaviour. For a larger change, describe the user problem and proposed approach in an issue before writing code. Use [private reporting](SECURITY.md) for security concerns.

## Work locally

1. Follow the [Windows setup instructions](README.md#build-from-source).
2. Create a branch from `main`. Keep the change focused on one workflow.
3. Run `npm run tauri dev` and reproduce the problem. Use test data for screenshots.
4. Follow existing patterns in [components](src/components) and [translations](src/locales). For native changes, check how the [frontend store](src/store.tsx) handles success and failure.

## Verify your change

Run the relevant checks from the repository root.

```powershell
npm run build
cargo check --manifest-path src-tauri/Cargo.toml --locked
cargo check --manifest-path src-tauri/Cargo.toml --locked --no-default-features
```

The frontend build checks TypeScript and bundles the app. The two Rust checks cover default and minimal features. For a UI change, also try the affected screen at 1280 × 800, the minimum window size. Check empty and populated states where applicable.

## Open a pull request

Explain the original problem, the change and how you verified it. Include any checks you could not run. Use synthetic data in screenshots and remove local paths, account details and private server links. Keep unrelated formatting, version bumps and release artifacts out of the diff.

Maintainers handle signing and distribution separately. Contributions do not require publishing credentials.
