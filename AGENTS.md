# Agent instructions

1. Read [README](README.md), [Roadmap](docs/roadmap.md), and [Development](docs/development.md). Consult [Architecture](docs/architecture.md) and [Product](docs/product.md) before changing behavior. Follow the user's requested scope.
2. Check the working tree and installed tooling. Run `npm ci`, `npm run format:check`, and `npm test` to establish a baseline. Read the relevant entry points before editing.
3. Keep the 3D office as the sole workspace. Add tools as in-world interactions or floating panels. Preserve camera, current mission, and task selection as tools open. Ambient activity must never affect real scheduling.
4. Preserve specialist assignment and independent review. Keep original project files untouched until acceptance. Treat failed browser verification as an evidence blocker. Never promote an unverified result to PASS.
5. Keep domain, application, infrastructure, HTTP, and frontend responsibilities separate. Use JavaScript ESM, descriptive names, kebab-case filenames, and the checked-in Prettier and EditorConfig settings.
6. Use English for new repository documentation and code comments. Existing Vietnamese UI strings serve the current audience.
7. Keep local data, screenshots, test artifacts, credentials, and machine-specific paths out of Git. Never disclose tokens or use production projects for smoke tests.
8. Before handing off, verify changed behavior, record tests and unresolved issues in the roadmap, and leave enough detail for a fresh clone to resume. Real Codex smoke tests consume account usage. Default tests use a fake runtime.

Start commands, local dependencies, and state portability are covered in the README. A clone carries engineering context, while Codex sign-in and mission history remain local.