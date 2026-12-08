# pgp

PGP Suite - A simple and easy-to-use client-side PGP tool.

**URL:** https://zzylos.github.io/pgp-online-fork/

Everything runs in the browser. To use it offline, download the repository and open `index.html`.

## Bundled libraries

All libraries are stored in `assets/` and copied unchanged from their official npm packages, so the
page loads nothing from other websites. A Content Security Policy in `index.html` blocks the page's
scripts from connecting to any server.

| File | Library | Version | License |
| --- | --- | --- | --- |
| `assets/js/openpgp.min.js` | [OpenPGP.js](https://openpgpjs.org/) (`dist/openpgp.min.js`) | 6.3.3 | LGPL-3.0-or-later (`assets/js/openpgp.LICENSE.txt`) |
| `assets/js/jquery-3.8.0.min.js` | [jQuery](https://jquery.com/) (`dist/jquery.min.js`) | 3.8.0 | MIT |
| `assets/js/bootstrap.min.js` | [Bootstrap](https://getbootstrap.com/docs/3.4/) (`dist/js/bootstrap.min.js`) | 3.4.1 | MIT |
| `assets/css/bootstrap.css` | Bootstrap (custom build) | 3.3.5 | MIT |

To update a library, download the new package (for example `npm pack openpgp@6`), copy the file
listed above over the old one, and update the version shown on the About tab. Keep jQuery on 3.x,
because Bootstrap 3 does not work with jQuery 4. Check for security advisories with `npm audit` or
the [GitHub Advisory Database](https://github.com/advisories).

## License

[MIT](LICENSE.md)
