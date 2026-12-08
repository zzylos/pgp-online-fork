/**
 * "Generate PGP Keys" tab: creates a new OpenPGP key pair in the browser with OpenPGP.js.
 */
'use strict';

(function () {
    // Key sizes offered for each algorithm. OpenPGP.js refuses RSA keys smaller than 2048 bits.
    const KEY_SIZES = {
        rsa: [
            { value: '2048', text: '2048 bits (minimum)' },
            { value: '4096', text: '4096 bits (recommended)' },
            { value: '8192', text: '8192 bits (very slow to generate)' }
        ],
        ecc: [
            { value: '25519', text: 'Curve25519 (fixed size)' }
        ]
    };
    const SECONDS_PER_YEAR = 365 * 24 * 60 * 60;

    const form = byId('keygen');
    const submit = byId('keygen-submit');
    const passphrase = byId('passphrase');
    const confirm = byId('passphrase-confirm');

    // The generated key pair, for the download buttons.
    let generated = null;

    function populateKeySizes() {
        const sizes = KEY_SIZES[byId('algorithm').value] || [];
        const select = byId('key-size');
        select.replaceChildren();
        if (sizes.length > 1) {
            const placeholder = new Option('Select key size...', '', true, true);
            placeholder.disabled = true;
            select.add(placeholder);
        }
        for (const size of sizes) {
            select.add(new Option(size.text, size.value));
        }
        select.disabled = false;
    }

    // Typing the passphrase twice catches typos. A typo here would make the new key unusable.
    function checkPassphrasesMatch() {
        confirm.setCustomValidity(confirm.value === passphrase.value ? '' : 'The two passphrases do not match.');
    }

    function buildOptions() {
        const userID = { name: byId('name').value.trim(), email: byId('email').value.trim() };
        const comment = byId('comment').value.trim();
        if (comment) {
            userID.comment = comment;
        }
        const years = parseInt(byId('expire').value, 10);
        const options = {
            userIDs: [userID],
            passphrase: passphrase.value,
            keyExpirationTime: years > 0 ? years * SECONDS_PER_YEAR : 0, // 0 means "never expires"
            format: 'armored'
        };
        // OpenPGP.js makes an ECC key unless told otherwise, so the type must always be set.
        if (byId('algorithm').value === 'ecc') {
            options.type = 'ecc';
            options.curve = 'curve25519Legacy'; // Ed25519 + Curve25519, the kind GnuPG makes by default
        } else {
            options.type = 'rsa';
            options.rsaBits = parseInt(byId('key-size').value, 10);
        }
        return options;
    }

    async function generateKeys(event) {
        event.preventDefault();
        clearAlert('keygen-alert');
        submit.disabled = true;
        submit.textContent = 'Generating... (this can take a while)';

        try {
            const result = await openpgp.generateKey(buildOptions());
            const key = await openpgp.readKey({ armoredKey: result.publicKey });
            generated = {
                publicKey: result.publicKey,
                privateKey: result.privateKey,
                revocationCertificate: result.revocationCertificate,
                keyID: formatKeyID(key.getKeyID()),
                fingerprint: key.getFingerprint()
            };
        } catch (err) {
            showAlert('keygen-alert', 'danger', 'Key generation failed: ' + friendlyError(err));
            submit.disabled = false;
            submit.textContent = 'Generate keys';
            return;
        }

        byId('pubkey').value = generated.publicKey;
        byId('privkey').value = generated.privateKey;
        byId('fingerprint').textContent = formatFingerprint(generated.fingerprint);
        byId('fingerprint-row').hidden = false;
        for (const id of ['download-pub', 'copy-pub', 'download-priv', 'download-rev']) {
            byId(id).disabled = false;
        }

        // Don't leave the passphrase sitting in the page, and lock the options: they now
        // describe the key that was made. The link below the button starts again.
        passphrase.value = '';
        confirm.value = '';
        byId('keygen-fields').disabled = true;
        submit.textContent = 'Finished';
        submit.classList.replace('btn-primary', 'btn-success');
        byId('keygen-again').hidden = false;
    }

    byId('algorithm').addEventListener('change', populateKeySizes);
    passphrase.addEventListener('input', checkPassphrasesMatch);
    confirm.addEventListener('input', checkPassphrasesMatch);
    form.addEventListener('submit', generateKeys);

    byId('download-pub').addEventListener('click', function () {
        saveFile(generated.publicKey, '0x' + generated.keyID + '-pub.asc');
    });
    byId('download-priv').addEventListener('click', function () {
        saveFile(generated.privateKey, '0x' + generated.keyID + '-sec.asc');
    });
    byId('download-rev').addEventListener('click', function () {
        saveFile(generated.revocationCertificate, '0x' + generated.keyID + '-revocation.asc');
    });
})();
