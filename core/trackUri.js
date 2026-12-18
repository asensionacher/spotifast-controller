// SPDX-License-Identifier: GPL-3.0-or-later

// MPRIS object paths identify a track for seeking, not for OpenUri.
export function trackUri(value) {
    if (typeof value !== 'string')
        return '';
    if (/^(spotify:(track|episode|album|playlist):[A-Za-z0-9]+|file:\/\/.+)$/.test(value))
        return value;
    const web = value.match(/^https:\/\/open\.spotify\.com\/(?:intl-[^/]+\/)?(track|episode|album|playlist)\/([A-Za-z0-9]+)(?:[?#].*)?$/);
    if (web)
        return `spotify:${web[1]}:${web[2]}`;
    const legacy = value.match(/^\/com\/spotify\/(track|episode)\/([A-Za-z0-9]+)$/);
    if (legacy)
        return `spotify:${legacy[1]}:${legacy[2]}`;
    const encoded = value.match(/^\/spotifast\/Track\/t((?:[0-9a-f]{2})+)$/i);
    if (encoded) {
        const bytes = Uint8Array.from(encoded[1].match(/../g), byte => parseInt(byte, 16));
        return trackUri(new TextDecoder().decode(bytes));
    }
    return '';
}
