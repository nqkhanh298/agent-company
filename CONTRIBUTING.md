# Contributing

Use Node.js 24 or newer and install locked dependencies with `npm ci`.

```sh
npm run format:check
npm test
```

Run `npm run format` to format modified sources. Keep changes focused and include evidence for behavior changes. See [development notes](docs/development.md) for integration and browser tests.

For a pull request, describe the problem, the change, how it was verified, and any migration or rollout concerns. Update the [roadmap](docs/roadmap.md) when a milestone or handoff changes. Use a disposable folder for real mission testing.

Do not commit local data or credentials. By contributing, you agree that your contributions are licensed under the project's [MIT License](LICENSE).