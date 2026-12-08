# pgp

PGP Suite - A simple and easy-to-use client-side PGP tool.

**URL:** https://zzylos.github.io/pgp-online-fork/

Everything runs in the browser. To use it offline, download the repository and open `index.html`.

## How it's built

Plain HTML, CSS and JavaScript, with no build step and no framework. Everything is stored in this
repository, so the page loads nothing from other websites. A Content Security Policy in `index.html`
blocks the page's scripts from connecting to any server.

| File | What it does |
| --- | --- |
| `index.html` | The page, including the icons (an inline SVG sprite at the top of `<body>`) |
| `assets/css/style.css` | All styles (a plain look based on Bootstrap 3's default theme) |
| `assets/js/util.js` | Shared helpers: downloads, alerts, error messages |
| `assets/js/ui.js` | Tabs and Copy buttons |
| `assets/js/keygen.js` | "Generate PGP Keys" tab |
| `assets/js/operations.js` | "PGP Operations" tab: sign, verify, encrypt, decrypt |

Third-party code:

| What | Version | License |
| --- | --- | --- |
| [OpenPGP.js](https://openpgpjs.org/): `assets/js/openpgp.min.js`, copied unchanged from the npm package's `dist/openpgp.min.js` | 6.3.3 | LGPL-3.0-or-later (`assets/js/openpgp.LICENSE.txt`) |
| [Bootstrap Icons](https://icons.getbootstrap.com/): 11 icons, copied into `index.html` | 1.13.2 | MIT |

To update OpenPGP.js, download the new package (for example `npm pack openpgp@6`), copy
`dist/openpgp.min.js` over `assets/js/openpgp.min.js`, and update the version shown on the About tab.
Check for security advisories with `npm audit` or the
[GitHub Advisory Database](https://github.com/advisories).

The page uses some newer browser features (CSS subgrid, `<details name>`, `:user-invalid`). All
current browsers support them. In older browsers the page still works, but panels may not line up
exactly and several FAQ answers can be open at once.

## License

[MIT](LICENSE.md)
