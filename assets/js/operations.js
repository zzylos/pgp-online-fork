/**
 * "PGP Operations" tab: sign, verify, encrypt and decrypt with OpenPGP.js.
 */
'use strict';

(function () {
    const ALERT = 'ops-alert';
    const input = byId('input-message');
    const output = byId('output-message');

    // A textarea can only hold text. When the user loads a binary (non-text) file as the
    // input message, its raw bytes are kept here instead.
    let binaryInput = null; // { name: string, bytes: Uint8Array } or null

    // What the "Download output" button saves.
    let lastOutput = null; // { data: string or Uint8Array, filename: string } or null

    /* ---------- Output ---------- */

    function resetOutput() {
        lastOutput = null;
        output.value = '';
        byId('download-output').disabled = true;
        byId('copy-output').disabled = true;
        clearAlert(ALERT);
    }

    function setOutput(data, filename) {
        const isText = typeof data === 'string';
        lastOutput = { data: data, filename: filename };
        output.value = isText ? data : '[Binary data, ' + data.length + ' bytes. Use "Download output" to save it.]';
        byId('download-output').disabled = false;
        byId('copy-output').disabled = !isText;
    }

    // Verified or decrypted data usually comes back as bytes. Show it as text when it is text.
    // Returns true if the data is binary.
    function setDataOutput(data, baseName) {
        const text = typeof data === 'string' ? data : bytesToText(data);
        if (text !== null) {
            setOutput(text, baseName + '.txt');
            return false;
        }
        setOutput(data, baseName + '.bin');
        return true;
    }

    /* ---------- Reading the inputs ---------- */

    // Your private key, unlocked with the passphrase (if it has one).
    async function getPrivateKey() {
        const armored = byId('private-key').value.trim();
        if (!armored) {
            throw new Error('Paste your private key first.');
        }
        const key = await openpgp.readPrivateKey({ armoredKey: armored });
        if (key.isDecrypted()) {
            return key; // the key has no passphrase
        }
        const passphrase = byId('ops-passphrase').value;
        if (!passphrase) {
            throw new Error('Your private key is protected by a passphrase. Type it in the passphrase box.');
        }
        return openpgp.decryptKey({ privateKey: key, passphrase: passphrase });
    }

    // The other person's public key(s), or null if the box is empty.
    async function getPublicKeys() {
        const armored = byId('public-keys').value.trim();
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
        if (input.value === '') {
            throw new Error('Write a message or load a file first.');
        }
        return input.value;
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
            return 'from key ID ' + formatKeyID(keyID);
        }
        return 'from "' + keyUserID(key) + '" (fingerprint ' + formatFingerprint(key.getFingerprint()) + ')';
    }

    function signatureProblem(err, keyID) {
        const message = err.message || String(err);
        if (/Could not find signing key/.test(message)) {
            return 'it was signed by key ID ' + formatKeyID(keyID) + ', which is not one of the public keys you gave';
        }
        if (/digest did not match|Signature verification failed/i.test(message)) {
            return 'the message was changed after it was signed, or the signature is damaged';
        }
        return message;
    }

    // Returns { good: "who signed it" } if a signature is valid, or { problem: "why not" }.
    async function checkSignatures(signatures, keys) {
        if (signatures.length === 0) {
            return { problem: 'this message is not signed' };
        }
        const problems = [];
        for (const signature of signatures) {
            try {
                await signature.verified; // throws if the signature is bad or made by a different key
                return { good: describeSigner(signature.keyID, keys) };
            } catch (err) {
                problems.push(signatureProblem(err, signature.keyID));
            }
        }
        return { problem: problems.join('; ') };
    }

    /* ---------- The four operations ---------- */

    // Runs an operation when its button is clicked. Old output is always cleared first, and
    // nothing is shown as output if the operation fails.
    function onClick(buttonId, operation) {
        byId(buttonId).addEventListener('click', async function () {
            const buttons = document.querySelectorAll('#operation-buttons button');
            resetOutput();
            buttons.forEach(function (b) { b.disabled = true; });
            try {
                await operation();
            } catch (err) {
                resetOutput();
                showAlert(ALERT, 'danger', friendlyError(err));
            } finally {
                buttons.forEach(function (b) { b.disabled = false; });
            }
        });
    }

    onClick('btn-sign', async function () {
        const signingKey = await getPrivateKey();
        let message;
        if (binaryInput) {
            // A file can't be "clearsigned", so the file and its signature go into one PGP message.
            message = await createInputMessage();
        } else {
            // Clearsigned text stays readable, and GnuPG and other PGP tools can check it.
            message = await openpgp.createCleartextMessage({ text: getInputText() });
        }
        try {
            await signingKey.getSigningKey();
        } catch (err) {
            throw new Error('Your private key can\'t be used to sign: ' + keyProblem(err) + '.');
        }
        const signed = await openpgp.sign({ message: message, signingKeys: signingKey });
        setOutput(signed, binaryInput ? binaryInput.name + '.asc' : 'signed-message.asc');
        showAlert(ALERT, 'success', 'Message signed.');
    });

    onClick('btn-verify', async function () {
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
            // Don't show the content of a message that failed the check.
            throw new Error('The signature could NOT be verified: ' + check.problem + '.');
        }
        setDataOutput(result.data, 'verified-message');
        showAlert(ALERT, 'success', 'Good signature ' + check.good + '.');
    });

    onClick('btn-encrypt', async function () {
        const keys = await getPublicKeys();
        if (!keys) {
            throw new Error("Paste the recipient's public key to encrypt a message for them.");
        }
        // Check each key first, so an error can say which person's key is the problem.
        for (const key of keys) {
            try {
                await key.getEncryptionKey();
            } catch (err) {
                throw new Error('The public key of "' + keyUserID(key) + '" can\'t be used to encrypt: ' + keyProblem(err) + '.');
            }
        }
        const options = { message: await createInputMessage(), encryptionKeys: keys };
        const sign = byId('private-key').value.trim() !== '';
        if (sign) {
            options.signingKeys = await getPrivateKey();
        }
        const encrypted = await openpgp.encrypt(options);
        setOutput(encrypted, binaryInput ? binaryInput.name + '.asc' : 'encrypted-message.asc');
        showAlert(ALERT, 'success', 'Message encrypted for ' + keys.length + (keys.length === 1 ? ' recipient' : ' recipients') +
            (sign ? ' and signed with your private key.' : '. It is not signed (add your private key to sign it).'));
    });

    onClick('btn-decrypt', async function () {
        const message = await readInputMessage();
        if (!(message instanceof openpgp.Message)) {
            throw new Error('This message is only signed, not encrypted. Use Verify instead.');
        }
        const recipients = message.getEncryptionKeyIDs();
        if (recipients.length === 0) {
            const hasPassword = message.packets.filterByTag(openpgp.enums.packet.symEncryptedSessionKey).length > 0;
            throw new Error(hasPassword
                ? 'This message is protected with a password, not a key. This tool can only decrypt messages encrypted for a key.'
                : 'This message is not encrypted. If it is signed, use Verify instead.');
        }
        const decryptionKey = await getPrivateKey();
        const myKeyIDs = decryptionKey.getKeyIDs();
        const forMe = recipients.some(function (id) {
            return id.isWildcard() || myKeyIDs.some(function (mine) { return mine.equals(id); });
        });
        if (!forMe) {
            throw new Error('This message was not encrypted for your private key. It is for key ID ' +
                recipients.map(formatKeyID).join(', ') + '.');
        }

        const keys = await getPublicKeys(); // optional: only needed to check a signature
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
                showAlert(ALERT, 'warning', 'Message decrypted, but the signature could NOT be verified: ' + check.problem +
                    '. Do not trust who this message claims to be from.' + fileNote);
            }
        }
    });

    byId('download-output').addEventListener('click', function () {
        if (lastOutput) {
            saveFile(lastOutput.data, lastOutput.filename);
        }
    });

    /* ---------- Loading files ---------- */

    function setStatus(targetId, text) {
        byId('status-' + targetId).textContent = text;
    }

    function setBinaryInput(name, bytes) {
        binaryInput = { name: name, bytes: bytes };
        input.value = '[File loaded: ' + name + ' (' + bytes.length + ' bytes). It is not text, so it is not shown here.]';
        input.readOnly = true;
        byId('remove-input-file').hidden = false;
    }

    function clearBinaryInput() {
        if (binaryInput) {
            binaryInput = null;
            input.value = '';
            input.readOnly = false;
        }
        byId('remove-input-file').hidden = true;
    }

    byId('remove-input-file').addEventListener('click', function () {
        clearBinaryInput();
        setStatus('input-message', '');
        input.focus();
    });

    // Typing in a box means it no longer holds just the loaded file.
    for (const id of ['private-key', 'public-keys', 'input-message']) {
        byId(id).addEventListener('input', function () { setStatus(id, ''); });
    }

    // Each file picker has data-target (the textarea to fill) and data-kind
    // ('message', 'private-key' or 'public-key').
    for (const picker of document.querySelectorAll('.file-loader')) {
        picker.addEventListener('change', async function () {
            const file = picker.files[0];
            if (!file) {
                return; // the user cancelled the file picker
            }
            const targetId = picker.getAttribute('data-target');
            const kind = picker.getAttribute('data-kind');
            picker.value = ''; // so the same file can be loaded again
            try {
                const bytes = new Uint8Array(await file.arrayBuffer());
                const text = bytesToText(bytes);
                if (kind === 'message') {
                    if (text !== null) {
                        clearBinaryInput();
                        input.value = text;
                    } else {
                        setBinaryInput(file.name, bytes);
                    }
                } else if (text !== null) {
                    byId(targetId).value = text;
                } else {
                    // A binary key file (e.g. from `gpg --export` without --armor): show it in text form.
                    const keys = kind === 'private-key'
                        ? [await openpgp.readPrivateKey({ binaryKey: bytes })]
                        : await openpgp.readKeys({ binaryKeys: bytes });
                    byId(targetId).value = keys.map(function (k) { return k.armor(); }).join('\n');
                }
                setStatus(targetId, 'Loaded: ' + file.name);
            } catch (err) {
                setStatus(targetId, '');
                showAlert(ALERT, 'danger', 'Could not read "' + file.name + '"' + (kind === 'message' ? '' : ' as a PGP key') + ': ' + friendlyError(err));
            }
        });
    }
})();
