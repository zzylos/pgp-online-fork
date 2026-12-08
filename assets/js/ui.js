/**
 * Page behaviour that isn't about PGP: the tabs and the "Copy" buttons.
 */
'use strict';

(function () {
    /* ---------- Tabs ---------- */

    const tabs = Array.from(document.querySelectorAll('[role="tab"]'));
    // Old links to the operations tab used "#sign".
    const ALIASES = { sign: 'operations' };

    function selectTab(tab, moveFocus) {
        for (const other of tabs) {
            const selected = other === tab;
            other.setAttribute('aria-selected', String(selected));
            other.tabIndex = selected ? 0 : -1;
            byId(other.getAttribute('aria-controls')).hidden = !selected;
        }
        if (moveFocus) {
            tab.focus();
        }
        // Remember the tab in the address bar, so a reload or a shared link opens the same tab.
        history.replaceState(null, '', '#' + tab.getAttribute('aria-controls'));
    }

    function tabFromHash() {
        const id = location.hash.slice(1);
        const panelId = ALIASES[id] || id;
        return tabs.find(function (tab) { return tab.getAttribute('aria-controls') === panelId; });
    }

    for (const tab of tabs) {
        tab.addEventListener('click', function (event) {
            event.preventDefault();
            selectTab(tab, false);
        });

        // Arrow keys, Home and End move between tabs (the usual keyboard behaviour for tabs).
        tab.addEventListener('keydown', function (event) {
            const index = tabs.indexOf(tab);
            const moves = {
                ArrowRight: index + 1,
                ArrowDown: index + 1,
                ArrowLeft: index - 1,
                ArrowUp: index - 1,
                Home: 0,
                End: tabs.length - 1
            };
            if (event.key in moves) {
                event.preventDefault();
                selectTab(tabs[(moves[event.key] + tabs.length) % tabs.length], true);
            }
        });
    }

    window.addEventListener('hashchange', function () {
        const tab = tabFromHash();
        if (tab) {
            selectTab(tab, false);
        }
    });

    const startTab = tabFromHash();
    if (startTab) {
        selectTab(startTab, false);
    }

    /* ---------- Copy buttons: <button data-copy="id-of-textarea"> ---------- */

    document.addEventListener('click', async function (event) {
        const button = event.target.closest('[data-copy]');
        if (!button) {
            return;
        }
        const field = byId(button.getAttribute('data-copy'));
        const label = button.querySelector('span');
        const original = label.textContent;
        try {
            await navigator.clipboard.writeText(field.value);
            label.textContent = 'Copied';
        } catch (err) {
            // The browser didn't allow it: select the text so the user can copy it themselves.
            field.focus();
            field.select();
            label.textContent = 'Press Ctrl+C to copy';
        }
        setTimeout(function () { label.textContent = original; }, 1500);
    });
})();
