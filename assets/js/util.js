/**
 * Small helpers shared by ui.js, keygen.js and operations.js.
 */
'use strict';

function byId(id) {
    return document.getElementById(id);
}

/**
 * Save text or bytes (Uint8Array) as a downloaded file. Nothing is sent to any server.
 */
function saveFile(data, filename) {
    const url = URL.createObjectURL(new Blob([data], { type: 'application/octet-stream' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.append(link);
    link.click();
    link.remove();
    // Free the memory once the browser has had time to start the download.
    setTimeout(function () { URL.revokeObjectURL(url); }, 30000);
}

/**
 * Make a small icon from the sprite at the top of index.html, e.g. icon('x').
 */
function icon(name) {
    const svgNS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(svgNS, 'svg');
    svg.setAttribute('class', 'icon');
    svg.setAttribute('aria-hidden', 'true');
    const use = document.createElementNS(svgNS, 'use');
    use.setAttribute('href', '#i-' + name);
    svg.append(use);
    return svg;
}

/**
 * Show an alert box in the element with id `containerId`, replacing any alert already there.
 * `kind` is 'success', 'warning' or 'danger'. The message is inserted as plain text,
 * never as HTML, because it can contain text from keys or messages made by other people.
 */
function showAlert(containerId, kind, message) {
    const alert = document.createElement('div');
    alert.className = 'alert alert-' + kind;

    const text = document.createElement('span');
    text.textContent = message;

    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'close';
    close.setAttribute('aria-label', 'Close');
    close.append(icon('x'));
    close.addEventListener('click', function () { alert.remove(); });

    alert.append(text, close);
    byId(containerId).replaceChildren(alert);
}

function clearAlert(containerId) {
    byId(containerId).replaceChildren();
}

/**
 * Return the bytes as a string if they look like UTF-8 text, or null if they look like binary data.
 */
function bytesToText(bytes) {
    let text;
    try {
        text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    } catch (e) {
        return null; // not valid UTF-8
    }
    // Binary data can happen to be valid UTF-8, but real text has almost no control characters.
    return /[\x00-\x08\x0E-\x1F\x7F]/.test(text) ? null : text;
}

/** Format a key fingerprint for people to read: "ABCD 1234 ...". */
function formatFingerprint(hex) {
    return hex.toUpperCase().match(/.{1,4}/g).join(' ');
}

/** Format an OpenPGP.js KeyID object as 16 capital hex digits. */
function formatKeyID(keyID) {
    return keyID.toHex().toUpperCase();
}

/** The first user ID of a key, e.g. 'Alice <alice@example.com>'. */
function keyUserID(key) {
    return key.getUserIDs()[0] || 'key ' + formatKeyID(key.getKeyID());
}

/**
 * Turn an error from OpenPGP.js into a message that says what went wrong and what to do.
 * Unknown errors are shown as they are.
 */
function friendlyError(err) {
    const message = (err && err.message) || String(err);
    const rules = [
        [/not of type private key/,
            'This is not a private key. Your private key starts with "-----BEGIN PGP PRIVATE KEY BLOCK-----".'],
        [/not of type public key/,
            'This is not a public key. A public key starts with "-----BEGIN PGP PUBLIC KEY BLOCK-----".'],
        [/Incorrect key passphrase/,
            'Wrong passphrase for your private key.'],
        [/Misformed armored text|Unknown ASCII armor type|not a valid base64|Ascii armor integrity check failed/i,
            'The PGP text is incomplete or damaged. Make sure you copied everything from the "-----BEGIN" line to the "-----END" line.'],
        [/Armored text not of type message/,
            'This is not a PGP message. A PGP message starts with "-----BEGIN PGP MESSAGE-----" or "-----BEGIN PGP SIGNED MESSAGE-----".']
    ];
    for (const [pattern, friendly] of rules) {
        if (pattern.test(message)) {
            return friendly;
        }
    }
    return message;
}

/**
 * Why a key can't be used (to encrypt or sign), in plain words.
 */
function keyProblem(err) {
    const message = (err && err.message) || String(err);
    if (/expired/i.test(message)) {
        return 'it has expired';
    }
    if (/revoked/i.test(message)) {
        return 'it has been revoked';
    }
    if (/Could not find valid (encryption|signing) key packet/.test(message)) {
        return /encryption/.test(message)
            ? 'it has no usable encryption key (it may have expired or been revoked, or be for signing only)'
            : 'it has no usable signing key (it may have expired or been revoked)';
    }
    return message;
}
