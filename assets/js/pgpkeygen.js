/**
 * "Generate PGP Keys" tab: creates a new OpenPGP key pair in the browser with OpenPGP.js.
 * Uses saveFile(), showAlert() and formatFingerprint() from util.js.
 */
$(function () {
    'use strict';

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

    // The last generated key pair, for the download buttons.
    let generated = null;

    function populateKeySizes() {
        const sizes = KEY_SIZES[$('#algorithm').val()] || [];
        const $select = $('#bitlength').empty();
        if (sizes.length > 1) {
            $('<option>', { value: '', text: 'Select key size...', disabled: true, selected: true }).appendTo($select);
        }
        sizes.forEach(function (size) {
            $('<option>', { value: size.value, text: size.text }).appendTo($select);
        });
        $select.prop('disabled', false);
    }

    // Typing the passphrase twice catches typos. A typo here would make the new key unusable.
    function checkPassphrasesMatch() {
        const confirm = document.getElementById('passphrase_confirm');
        confirm.setCustomValidity(confirm.value === $('#passphrase').val() ? '' : 'The two passphrases do not match.');
    }

    async function generateKeys(event) {
        event.preventDefault();

        const userID = { name: $.trim($('#name').val()), email: $.trim($('#email').val()) };
        const comment = $.trim($('#comments').val());
        if (comment) {
            userID.comment = comment;
        }
        const years = parseInt($('#expire').val(), 10);

        const options = {
            userIDs: [userID],
            passphrase: $('#passphrase').val(),
            keyExpirationTime: years > 0 ? years * SECONDS_PER_YEAR : 0, // 0 means "never expires"
            format: 'armored'
        };
        // OpenPGP.js makes an ECC key unless told otherwise, so the type must always be set.
        if ($('#algorithm').val() === 'ecc') {
            options.type = 'ecc';
            options.curve = 'curve25519Legacy'; // Ed25519 + Curve25519, the kind GnuPG makes by default
        } else {
            options.type = 'rsa';
            options.rsaBits = parseInt($('#bitlength').val(), 10);
        }

        const $button = $('#generate_keys_btn');
        $('#keygen_alert').empty();
        $button.prop('disabled', true).val('Generating... (this can take a while)');

        try {
            const result = await openpgp.generateKey(options);
            const key = await openpgp.readKey({ armoredKey: result.publicKey });
            generated = {
                publicKey: result.publicKey,
                privateKey: result.privateKey,
                revocationCertificate: result.revocationCertificate,
                keyID: key.getKeyID().toHex().toUpperCase(),
                fingerprint: key.getFingerprint()
            };
        } catch (err) {
            showAlert('#keygen_alert', 'danger', 'Key generation failed: ' + err.message);
            $button.prop('disabled', false).val('Generate keys');
            return;
        }

        $('#pubkey').val(generated.publicKey);
        $('#privkey').val(generated.privateKey);
        $('#key_fingerprint').text(formatFingerprint(generated.fingerprint));
        $('#key_fingerprint_row').removeClass('hidden');
        $('#download_pub_key, #download_priv_key, #download_rev_cert').prop('disabled', false);

        // Don't leave the passphrase sitting in the page.
        $('#passphrase, #passphrase_confirm').val('');

        // To make another key, the user reloads the page with the link below the button.
        $button.val('Finished').removeClass('btn-primary').addClass('btn-success');
        $('#start_again_btn').removeClass('hide');
    }

    $('#algorithm').on('change', populateKeySizes);
    $('#passphrase, #passphrase_confirm').on('input', checkPassphrasesMatch);
    $('form#keygen').on('submit', generateKeys);

    $('#download_pub_key').on('click', function () {
        saveFile(generated.publicKey, '0x' + generated.keyID + '-pub.asc');
    });
    $('#download_priv_key').on('click', function () {
        saveFile(generated.privateKey, '0x' + generated.keyID + '-sec.asc');
    });
    $('#download_rev_cert').on('click', function () {
        saveFile(generated.revocationCertificate, '0x' + generated.keyID + '-revocation.asc');
    });

    $('#name, #email, #comments, #algorithm, #bitlength, #expire, #passphrase, #passphrase_confirm').tooltip({
        trigger: 'hover',
        placement: 'top'
    });
    $('[data-toggle="popover"]').popover({ placement: 'top' }).on('click', function (event) {
        event.preventDefault(); // these are help links, not real links
    });
});
