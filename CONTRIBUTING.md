# Contributing

Reports, ideas and changes are welcome.

## Report a fault

Open an issue and choose "Something is wrong". Say what you did, what happened, and what you expected. **Copy PGN** in the game gives us the moves. The version is at the end of the Settings tab.

## Suggest an idea

Open an issue and choose "An idea". Say what you would like to do that you can't do now.

## Change something

1. For anything larger than a correction, open an issue first, so that we can agree on the way.
2. Set up the project as described in [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md), and read [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) if your change involves more than one file.
3. Change the sources in `src/`, not `index.html`.
4. Add a test. For a fault, one that fails without your correction.
5. Correct the documents in `docs/` if they no longer match, and add a line to `CHANGELOG.md`.
6. Run `npm run build`, `npm run check` and `npm run test:browser`.
7. Open a pull request, with the built `index.html` in it.

## Licence of your changes

This project is under the [MIT License](LICENSE). By opening a pull request, you agree that your change is published under the same licence. Only send what you wrote yourself, or what may be published under it.

## What fits this project

- The game stays one file without libraries, and contacts no server.
- It stays usable with the keyboard, on small screens, and without animation.
- Changes that make the AI play differently need new measurements, see [docs/RATINGS.md](docs/RATINGS.md).
