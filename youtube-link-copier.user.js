// ==UserScript==
// @name         YouTube Copy as Markdown
// @namespace    http://tampermonkey.net/
// @version      1.3
// @description  Adds a button to copy video info as markdown
// @author       You
// @match        https://www.youtube.com/watch?v=*
// @match        https://www.youtube.com/watch?*
// @match        https://youtu.be/*
// @grant        GM_setClipboard
// ==/UserScript==

(function() {
    'use strict';

    const DEBUG = true;
    const LOG_PREFIX = '[yt-md]';
    function log(...args) { if (DEBUG) console.log(LOG_PREFIX, ...args); }
    function warn(...args) { if (DEBUG) console.warn(LOG_PREFIX, ...args); }

    // All injected markdown buttons carry this role attribute, so they can be
    // found even though each one has a unique id.
    const MARKDOWN_BUTTON_SELECTOR = '[data-ytmd-role="markdown-copy-button"]';

    // Function to create the Markdown icon
    function createMarkdownIcon() {
        const svgNS = "http://www.w3.org/2000/svg";
        const svg = document.createElementNS(svgNS, "svg");
        svg.setAttribute("xmlns", svgNS);
        svg.setAttribute("height", "24");
        svg.setAttribute("viewBox", "0 0 1024 1024");
        svg.setAttribute("width", "24");
        svg.setAttribute("focusable", "false");
        svg.setAttribute("aria-hidden", "true");
        svg.style.pointerEvents = "none";
        svg.style.display = "inherit";
        svg.style.width = "100%";
        svg.style.height = "100%";

        const path = document.createElementNS(svgNS, "path");
        path.setAttribute("fill", "currentColor");
        path.setAttribute("d", "M922 319q-1 0 -2 1h-11v0h-836q-18 0 -33.5 8.5t-25.5 22.5q-17 26 -13 57v461q1 18 11 32.5t24 22.5q25 14 55 10v1l843 -1q18 -1 32.5 -11t22.5 -24q14 -24 10 -55h1l-1 -459q-1 -17 -11 -31.5t-24 -23.5q-19 -10 -42 -11zM918 367h2q12 0 20 5q6 3 8.5 6.5t2.5 9.5l1 456v3q2 16 -5 29q-3 5 -6.5 7.5t-9.5 2.5l-840 1h-3q-16 2 -28 -5q-6 -3 -8.5 -6.5t-2.5 -9.5v-458l-1 -4q-2 -14 5.5 -25t18.5 -11h837zM145 464v327h96v-188l96 120l96 -120v188h96v-327h-96l-96 120l-96 -120h-96zM697 464v168h-96l144 159l144 -159h-96v-168h-96z");

        svg.appendChild(path);
        return svg;
    }

    // Short one-line description of an element, used to tag buttons.
    function describeElement(el) {
        if (!el) return 'none';
        let desc = el.tagName.toLowerCase();
        if (el.id) desc += '#' + el.id;
        if (el.classList && el.classList.length) {
            desc += '.' + Array.from(el.classList).slice(0, 3).join('.');
        }
        return desc;
    }

    // Incremented for every markdown button built, so duplicates are
    // distinguishable: id="ytmd-markdown-button-1", "...-2", etc.
    let markdownButtonInstance = 0;

    // Function to create the button by cloning the share button
    function createMarkdownButton(shareButton, info) {
        const buttonViewModel = shareButton.closest('yt-button-view-model');
        if (!buttonViewModel) {
            warn("createMarkdownButton: no yt-button-view-model ancestor of share button");
            return null;
        }
        const clonedViewModel = buttonViewModel.cloneNode(true);

        const clonedButton = clonedViewModel.querySelector('button[aria-label="Share"]');
        if (!clonedButton) {
            warn("createMarkdownButton: cloned tree has no button[aria-label=Share]");
            return null;
        }

        clonedButton.setAttribute('aria-label', 'Copy as Markdown');

        const textContent = clonedButton.querySelector('.ytSpecButtonShapeNextButtonTextContent');
        if (textContent) {
            textContent.textContent = 'Markdown';
        }

        const iconContainer = clonedButton.querySelector('.ytSpecButtonShapeNextIcon');
        if (iconContainer) {
            while (iconContainer.firstChild) {
                iconContainer.removeChild(iconContainer.firstChild);
            }

            const iconWrapper = document.createElement('span');
            iconWrapper.className = 'ytIconWrapperHost';
            iconWrapper.style.width = '24px';
            iconWrapper.style.height = '24px';

            const iconShape = document.createElement('span');
            iconShape.className = 'yt-icon-shape ytSpecIconShapeHost';

            const iconDiv = document.createElement('div');
            iconDiv.style.width = '100%';
            iconDiv.style.height = '100%';
            iconDiv.style.display = 'block';
            iconDiv.style.fill = 'currentcolor';

            iconDiv.appendChild(createMarkdownIcon());
            iconShape.appendChild(iconDiv);
            iconWrapper.appendChild(iconShape);
            iconContainer.appendChild(iconWrapper);
        } else {
            warn("createMarkdownButton: no .ytSpecButtonShapeNextIcon in cloned button");
        }

        const instanceId = ++markdownButtonInstance;
        const baseId = 'ytmd-markdown-button-' + instanceId;
        const tags = {
            'data-ytmd-role': 'markdown-copy-button',
            'data-ytmd-instance': String(instanceId),
            'data-ytmd-share-index': String(info.shareIndex),
            'data-ytmd-share-count': String(info.shareCount),
            'data-ytmd-container': describeElement(info.container),
            'data-ytmd-url': window.location.href,
            'data-ytmd-created': new Date().toISOString(),
        };
        clonedViewModel.id = baseId;
        clonedButton.id = baseId + '-btn';
        for (const [name, value] of Object.entries(tags)) {
            clonedViewModel.setAttribute(name, value);
            clonedButton.setAttribute(name, value);
        }
        log(`created markdown button instance ${instanceId} in ${tags['data-ytmd-container']} ` +
            `(share #${info.shareIndex} of ${info.shareCount})`);
        return clonedViewModel;
    }

    // Function to show notification
    function showNotification(message) {
        const notification = document.createElement('div');
        notification.textContent = message;
        notification.style.cssText = `
            position: fixed; bottom: 20px; left: 50%; transform: translateX(-50%);
            background: #065fd4; color: white; padding: 10px 20px;
            border-radius: 4px; font-family: 'YouTube Sans', sans-serif;
            font-size: 14px; z-index: 10000; opacity: 0;
            transition: opacity 0.3s ease; pointer-events: none;
        `;
        document.body.appendChild(notification);

        setTimeout(function() {
            notification.style.opacity = '1';
        }, 10);

        setTimeout(function() {
            notification.style.opacity = '0';
            setTimeout(function() {
                notification.remove();
            }, 300);
        }, 2000);
    }

    // Helper: dump an element's ancestor chain for debugging.
    function ancestorChain(el) {
        const chain = [];
        let cur = el;
        let depth = 0;
        while (cur && depth < 20) {
            let desc = cur.tagName ? cur.tagName.toLowerCase() : String(cur);
            if (cur.id) desc += '#' + cur.id;
            if (cur.classList && cur.classList.length) {
                desc += '.' + Array.from(cur.classList).slice(0, 3).join('.');
            }
            chain.push(desc);
            cur = cur.parentElement;
            depth++;
        }
        return chain.join(' > ');
    }

    // We only want to spam the ancestor-chain dump once per "stuck" episode.
    let dumpedAncestors = false;

    // Re-query every attempt. Iterate ALL Share buttons on the page and pick
    // the one that lives inside the actions menu.
    function tryFindShareAndContainer() {
        const buttons = document.querySelectorAll('button[aria-label="Share"]');

        if (buttons.length === 0) {
            log("poll: no button[aria-label=Share] yet");
            return null;
        }

        const reasons = [];

        for (let i = 0; i < buttons.length; i++) {
            const shareButton = buttons[i];

            if (!shareButton.isConnected) {
                reasons.push(`#${i}: disconnected`);
                continue;
            }

            const container =
                shareButton.closest('.top-level-buttons') ||
                shareButton.closest('#top-level-buttons-computed');

            if (!container) {
                reasons.push(`#${i}: no top-level-buttons ancestor`);
                continue;
            }

            const shareViewModel = shareButton.closest('yt-button-view-model');
            if (!shareViewModel) {
                reasons.push(`#${i}: no yt-button-view-model ancestor`);
                continue;
            }

            // Reset the "already dumped" flag on success so we dump again
            // if a later run gets stuck.
            dumpedAncestors = false;
            log(`poll: using share button #${i} of ${buttons.length}`);
            return { shareButton, container, shareViewModel, shareIndex: i, shareCount: buttons.length };
        }

        // None usable. Dump details once, then keep polling quietly.
        if (!dumpedAncestors) {
            dumpedAncestors = true;
            warn(`poll: found ${buttons.length} Share button(s) but none usable: ${reasons.join('; ')}`);
            for (let i = 0; i < buttons.length; i++) {
                warn(`  Share button #${i} ancestor chain:`);
                warn(`    ${ancestorChain(buttons[i])}`);
            }
            warn("  (this dump will not repeat until a usable button is found)");
        }
        return null;
    }

    async function waitForShareAndContainer(timeoutMs = 30000) {
        const start = Date.now();
        let attempts = 0;
        while (Date.now() - start < timeoutMs) {
            attempts++;
            const found = tryFindShareAndContainer();
            if (found) {
                log(`poll: success after ${attempts} attempt(s)`);
                return found;
            }
            await new Promise(r => setTimeout(r, 250));
        }
        warn(`poll: gave up after ${timeoutMs}ms / ${attempts} attempt(s)`);
        return null;
    }

    let addingButton = false;

    async function addButton() {
        if (addingButton) {
            log("addButton: already running, skipping");
            return;
        }
        addingButton = true;
        try {
            log("addButton: starting");

            if (document.querySelector(MARKDOWN_BUTTON_SELECTOR)) {
                log("addButton: markdown button already exists, skipping");
                return;
            }

            const found = await waitForShareAndContainer();
            if (!found) {
                warn("addButton: never found a usable share button + container");
                return;
            }

            if (!found.shareButton.isConnected || !found.container.isConnected) {
                warn("addButton: elements went stale between await and mutation, retrying");
                return addButton();
            }
            if (document.querySelector(MARKDOWN_BUTTON_SELECTOR)) {
                log("addButton: markdown button appeared while waiting, skipping");
                return;
            }

            const markdownButton = createMarkdownButton(found.shareButton, {
                shareIndex: found.shareIndex,
                shareCount: found.shareCount,
                container: found.container,
            });
            if (!markdownButton) {
                warn("addButton: failed to build markdown button");
                return;
            }

            if (!found.shareViewModel.isConnected ||
                !found.container.contains(found.shareViewModel)) {
                warn("addButton: share view model detached before insert, retrying");
                return addButton();
            }

            const beforeCount = document.querySelectorAll(MARKDOWN_BUTTON_SELECTOR).length;
            found.container.insertBefore(markdownButton, found.shareViewModel);
            const afterCount = document.querySelectorAll(MARKDOWN_BUTTON_SELECTOR).length;
            log(`addButton: inserted markdown button (instances in DOM: ${beforeCount} -> ${afterCount})`);
            if (afterCount > 1) {
                warn(`addButton: ${afterCount} markdown buttons now in DOM:`);
                document.querySelectorAll(MARKDOWN_BUTTON_SELECTOR).forEach((el, i) => {
                    warn(`  [${i}] id=${el.id} instance=${el.getAttribute('data-ytmd-instance')} ` +
                         `container=${el.getAttribute('data-ytmd-container')} ` +
                         `shareIndex=${el.getAttribute('data-ytmd-share-index')}/${el.getAttribute('data-ytmd-share-count')} ` +
                         `created=${el.getAttribute('data-ytmd-created')} url=${el.getAttribute('data-ytmd-url')}`);
                });
            }

            const button = markdownButton.querySelector('button');
            button.addEventListener('click', async function() {
                const url = window.location.href;
                const titleElement = document.querySelector(
                    'h1.ytd-video-primary-info-renderer yt-formatted-string, h1.style-scope.ytd-watch-metadata yt-formatted-string'
                );
                const title = titleElement ? titleElement.textContent.trim() : 'Unknown Title';
                const channelElement = document.querySelector(
                    '#owner #channel-name yt-formatted-string a, ytd-channel-name yt-formatted-string a'
                );
                const channel = channelElement ? channelElement.textContent.trim() : 'Unknown Channel';
                const markdown = '**' + channel + ':**\n[' + title + '](' + url + ')  \n';
                log("copying markdown:", JSON.stringify(markdown));
                GM_setClipboard(markdown, 'text');
                showNotification('✓ Copied to clipboard!');
            });
        } finally {
            addingButton = false;
        }
    }

    // Re-run on SPA navigation.
    window.addEventListener('yt-navigate-finish', () => {
        log("yt-navigate-finish: scheduling addButton");
        setTimeout(addButton, 500);
    });

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', addButton);
    } else {
        addButton();
    }
})();