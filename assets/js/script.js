/**
 * "PGP Operations" tab: sign, verify, encrypt and decrypt with OpenPGP.js.
 * Uses saveFile(), showAlert(), bytesToText() and formatFingerprint() from util.js.
 */
$(function () {
    'use strict';

    const ALERT = '#vrAlert_signed';

    // A textarea can only hold text. When the user loads a binary (non-text) file as the
    // input message, its raw bytes are kept here instead.
    let binaryInput = null; // { name: string, bytes: Uint8Array } or null

    // What the "Download output" button saves.
    let lastOutput = null; // { data: string or Uint8Array, filename: string } or null

    /* ---------- Output ---------- */

    function resetOutput() {
        lastOutput = null;
        $('#signed-text').val('');
        $('#download-output').addClass('hidden');
        $(ALERT).empty();
    }

    function setOutput(data, filename) {
        lastOutput = { data: data, filename: filename };
        $('#signed-text').val(typeof data === 'string'
            ? data
            : '[Binary data, ' + data.length + ' bytes. Use "Download output" to save it.]');
        $('#download-output').removeClass('hidden');
    }

    // Verified or decrypted data usually comes back as bytes. Show it as text when it is text.
    // Returns true if the data is binary.
    function setDataOutput(bytes, baseName) {
        const text = typeof bytes === 'string' ? bytes : bytesToText(bytes);
        if (text !== null) {
            setOutput(text, baseName + '.txt');
            return false;
        }
        setOutput(bytes, baseName + '.bin');
        return true;
    }

    /* ---------- Reading the inputs ---------- */

    // Your private key, unlocked with the passphrase (if it has one).
    async function getPrivateKey() {
        const armored = $.trim($('#sign-private-key').val());
        if (!armored) {
            throw new Error('Paste your private key first.');
        }
        const key = await openpgp.readPrivateKey({ armoredKey: armored });
        if (key.isDecrypted()) {
            return key; // the key has no passphrase
        }
        return openpgp.decryptKey({ privateKey: key, passphrase: $('#sign-passphrase').val() });
    }

    // The other person's public key(s), or null if the box is empty.
    async function getPublicKeys() {
        const armored = $.trim($('#Signer-public-key').val());
        if (!armored) {
            return null;
        }
        // Several keys may be pasted one after another. OpenPGP.js would silently read only the
        // first "BEGIN ... END" block, so read each block separately.
        const blocks = armored.match(/-----BEGIN PGP (PUBLIC|PRIVATE) KEY BLOCK-----[\s\S]*?-----END PGP \1 KEY BLOCK-----/g);
        if (!blocks) {
            return openpgp.readKeys({ armoredKeys: armored }); // let OpenPGP.js explain what is wrong
        }
        const keyLists = await Promise.all(blocks.map(function (block) {
            return openpgp.readKeys({ armoredKeys: block });
        }));
        return keyLists.flat();
    }

    function getInputText() {
        const text = $('#sign-plain-text').val();
        if (text === '') {
            throw new Error('Write a message or load a file first.');
        }
        return text;
    }

    // The input as a new message, for Sign and Encrypt.
    function createInputMessage() {
        if (binaryInput) {
            return openpgp.createMessage({ binary: binaryInput.bytes, filename: binaryInput.name });
        }
        return openpgp.createMessage({ text: getInputText() });
    }

    // The input as an existing OpenPGP message, for Verify and Decrypt.
    function readInputMessage() {
        if (binaryInput) {
            return openpgp.readMessage({ binaryMessage: binaryInput.bytes });
        }
        const text = getInputText();
        if (text.indexOf('-----BEGIN PGP SIGNED MESSAGE-----') !== -1) {
            return openpgp.readCleartextMessage({ cleartextMessage: text }); // e.g. from `gpg --clearsign`
        }
        return openpgp.readMessage({ armoredMessage: text });
    }

    /* ---------- Signatures ---------- */

    function describeSigner(keyID, keys) {
        const key = keys.find(function (k) { return k.getKeys(keyID).length > 0; });
        if (!key) {
            return 'from key ID ' + keyID.toHex().toUpperCase();
        }
        const userID = key.getUserIDs()[0] || '(no name)';
        return 'from "' + userID + '" (fingerprint ' + formatFingerprint(key.getFingerprint()) + ')';
    }

    // Returns { good: "who signed it" } if a signature is valid, or { problem: "why not" }.
    async function checkSignatures(signatures, keys) {
        if (signatures.length === 0) {
            return { problem: 'This message is not signed.' };
        }
        const problems = [];
        for (const signature of signatures) {
            try {
                await signature.verified; // throws if the signature is bad or made by a different key
                return { good: describeSigner(signature.keyID, keys) };
            } catch (err) {
                problems.push(err.message);
            }
        }
        return { problem: 'The signature could NOT be verified: ' + problems.join('; ') };
    }

    /* ---------- The four operations ---------- */

    // Runs an operation when its button is clicked. Old output is always cleared first, and
    // nothing is shown as output if the operation fails.
    function onClick(button, operation) {
        $(button).on('click', async function () {
            const $buttons = $('#operation-buttons button');
            resetOutput();
            $buttons.prop('disabled', true);
            try {
                await operation();
            } catch (err) {
                resetOutput();
                showAlert(ALERT, 'danger', err.message);
            } finally {
                $buttons.prop('disabled', false);
            }
        });
    }

    onClick('#sign-button', async function () {
        const signingKey = await getPrivateKey();
        let message;
        if (binaryInput) {
            // A file can't be "clearsigned", so the file and its signature go into one PGP message.
            message = await createInputMessage();
        } else {
            // Clearsigned text stays readable, and GnuPG and other PGP tools can check it.
            message = await openpgp.createCleartextMessage({ text: getInputText() });
        }
        const signed = await openpgp.sign({ message: message, signingKeys: signingKey });
        setOutput(signed, binaryInput ? binaryInput.name + '.asc' : 'signed-message.asc');
        showAlert(ALERT, 'success', 'Message signed.');
    });

    onClick('#verify-signature', async function () {
        const keys = await getPublicKeys();
        if (!keys) {
            throw new Error("Paste the signer's public key to check the signature.");
        }
        const message = await readInputMessage();
        if (message instanceof openpgp.Message && message.getEncryptionKeyIDs().length > 0) {
            throw new Error('This message is encrypted. Use Decrypt instead (it also checks the signature).');
        }
        // A clearsigned message is always text; other messages may contain a binary file.
        const format = message instanceof openpgp.CleartextMessage ? 'utf8' : 'binary';
        const result = await openpgp.verify({ message: message, verificationKeys: keys, format: format });
        const check = await checkSignatures(result.signatures, keys);
        if (!check.good) {
            throw new Error(check.problem); // don't show the content of a message that failed the check
        }
        setDataOutput(result.data, 'verified-message');
        showAlert(ALERT, 'success', 'Good signature ' + check.good + '.');
    });

    onClick('#signencrypt-button', async function () {
        const keys = await getPublicKeys();
        if (!keys) {
            throw new Error("Paste the recipient's public key to encrypt a message for them.");
        }
        const options = { message: await createInputMessage(), encryptionKeys: keys };
        const sign = $.trim($('#sign-private-key').val()) !== '';
        if (sign) {
            options.signingKeys = await getPrivateKey();
        }
        const encrypted = await openpgp.encrypt(options);
        setOutput(encrypted, binaryInput ? binaryInput.name + '.asc' : 'encrypted-message.asc');
        showAlert(ALERT, 'success', 'Message encrypted for ' + keys.length + (keys.length === 1 ? ' recipient' : ' recipients') +
            (sign ? ' and signed with your private key.' : '. It is not signed (add your private key to sign it).'));
    });

    onClick('#decryption-button', async function () {
        const decryptionKey = await getPrivateKey();
        const keys = await getPublicKeys(); // optional: only needed to check a signature
        const message = await readInputMessage();
        if (!(message instanceof openpgp.Message)) {
            throw new Error('This message is only signed, not encrypted. Use Verify instead.');
        }
        const options = { message: message, decryptionKeys: decryptionKey, format: 'binary' };
        if (keys) {
            options.verificationKeys = keys;
        }
        const result = await openpgp.decrypt(options);
        const isBinary = setDataOutput(result.data, 'decrypted-message');
        // The file name comes from the sender, so it is only shown, never used for the download.
        const fileNote = isBinary && result.filename ? ' The sender named the file "' + result.filename + '".' : '';

        if (result.signatures.length === 0) {
            showAlert(ALERT, 'success', 'Message decrypted. It was not signed, so there is no proof of who sent it.' + fileNote);
        } else if (!keys) {
            showAlert(ALERT, 'warning', "Message decrypted. It is signed, but the signature was not checked because no sender's public key was given." + fileNote);
        } else {
            const check = await checkSignatures(result.signatures, keys);
            if (check.good) {
                showAlert(ALERT, 'success', 'Message decrypted. Good signature ' + check.good + '.' + fileNote);
            } else {
                showAlert(ALERT, 'warning', 'Message decrypted, but ' + check.problem.charAt(0).toLowerCase() + check.problem.slice(1) +
                    ' Do not trust who this message claims to be from.' + fileNote);
            }
        }
    });

    $('#download-output').on('click', function () {
        if (lastOutput) {
            saveFile(lastOutput.data, lastOutput.filename);
        }
    });

    /* ---------- Loading files ---------- */

    function setBinaryInput(name, bytes) {
        binaryInput = { name: name, bytes: bytes };
        $('#sign-plain-text')
            .val('[File loaded: ' + name + ' (' + bytes.length + ' bytes). It is not text, so it is not shown here. ' +
                 'Double-click this box to remove it and type a message instead.]')
            .prop('readonly', true);
    }

    function clearBinaryInput() {
        if (binaryInput) {
            binaryInput = null;
            $('#sign-plain-text').val('').prop('readonly', false);
        }
    }

    $('#sign-plain-text').on('dblclick', clearBinaryInput);

    // Each file picker has data-target (the textarea to fill) and data-kind
    // ('message', 'private-key' or 'public-key').
    $('.file-loader').on('change', function () {
        const input = this;
        const file = input.files[0];
        if (!file) {
            return; // the user cancelled the file picker
        }
        const $target = $('#' + input.getAttribute('data-target'));
        const kind = input.getAttribute('data-kind');
        const reader = new FileReader();

        reader.onload = async function () {
            const bytes = new Uint8Array(reader.result);
            const text = bytesToText(bytes);
            try {
                if (kind === 'message') {
                    if (text !== null) {
                        clearBinaryInput();
                        $target.val(text);
                    } else {
                        setBinaryInput(file.name, bytes);
                    }
                } else if (text !== null) {
                    $target.val(text);
                } else {
                    // A binary key file (e.g. from `gpg --export` without --armor): show it in text form.
                    const keys = kind === 'private-key'
                        ? [await openpgp.readPrivateKey({ binaryKey: bytes })]
                        : await openpgp.readKeys({ binaryKeys: bytes });
                    $target.val(keys.map(function (k) { return k.armor(); }).join('\n'));
                }
            } catch (err) {
                showAlert(ALERT, 'danger', 'Could not read "' + file.name + '" as a PGP key: ' + err.message);
            }
            input.value = ''; // so the same file can be loaded again
        };
        reader.onerror = function () {
            showAlert(ALERT, 'danger', 'Could not read "' + file.name + '".');
            input.value = '';
        };
        reader.readAsArrayBuffer(file);
    });
});
