/**
 * Small helpers shared by the key generator (pgpkeygen.js) and the PGP operations tab (script.js).
 */

/**
 * Save text or bytes (Uint8Array) as a downloaded file. Nothing is sent to any server.
 */
function saveFile(data, filename) {
    var blob = new Blob([data], { type: 'application/octet-stream' });
    var url = URL.createObjectURL(blob);
    var link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    // Free the memory once the browser has had time to start the download.
    setTimeout(function () { URL.revokeObjectURL(url); }, 30000);
}

/**
 * Show a Bootstrap alert inside `container`, replacing any alert already there.
 * `kind` is 'success', 'warning' or 'danger'. The message is inserted as plain text,
 * never as HTML, because it can contain text from keys or messages made by other people.
 */
function showAlert(container, kind, message) {
    var $alert = $('<div class="alert alert-dismissible fade in" role="alert"></div>').addClass('alert-' + kind);
    $('<button type="button" class="close" data-dismiss="alert" aria-label="Close"><span aria-hidden="true">&times;</span></button>').appendTo($alert);
    $('<span></span>').text(message).appendTo($alert);
    $(container).empty().append($alert);
}

/**
 * Return the bytes as a string if they look like UTF-8 text, or null if they look like binary data.
 */
function bytesToText(bytes) {
    var text;
    try {
        text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    } catch (e) {
        return null; // not valid UTF-8
    }
    // Binary data can happen to be valid UTF-8, but real text has almost no control characters.
    return /[\x00-\x08\x0E-\x1F\x7F]/.test(text) ? null : text;
}

/**
 * Format a key fingerprint for people to read: "ABCD 1234 ...".
 */
function formatFingerprint(hex) {
    return hex.toUpperCase().match(/.{1,4}/g).join(' ');
}
