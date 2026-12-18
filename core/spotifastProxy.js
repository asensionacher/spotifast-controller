// SPDX-License-Identifier: GPL-3.0-or-later
import { MprisClient } from './mprisClient.js';
import { trackUri } from './trackUri.js';

export class SpotifastProxy {
    constructor(onChange) {
        this.client = new MprisClient('org.mpris.MediaPlayer2.spotifast', position => {
            if (position !== undefined)
                this._seekedCallback?.(position);
            onChange?.();
        });
    }

    async init() {
        await this.client.init();
    }

    onSeeked(callback) {
        this._seekedCallback = callback;
    }

    getInfo() {
        const meta = this.client.Metadata;
        if (!meta || !Object.keys(meta).length)
            return null;
        return {
            source: 'Spotifast',
            status: this.client.Status,
            title: meta['xesam:title'] || 'Unknown Track',
            artist: meta['xesam:artist']?.join(', ') || 'Unknown Artist',
            album: meta['xesam:album'] || '',
            artUrl: meta['mpris:artUrl'],
            trackId: meta['mpris:trackid'],
            uri: trackUri(meta['xesam:url']) || trackUri(meta['mpris:trackid']),
            length: meta['mpris:length'] || 0,
            position: this.client.Position,
            shuffle: this.client.Shuffle,
            loopStatus: this.client.LoopStatus,
            canSeek: this.client.CanSeek,
            rate: this.client.Rate,
        };
    }

    seek(percent) {
        const info = this.getInfo();
        if (info?.length && Number.isFinite(percent))
            this.client.seek(info.trackId, Math.floor(Math.max(0, Math.min(1, percent)) * info.length));
    }

    controls() {
        return {
            playPause: () => this.client.playPause(),
            next: () => this.client.next(),
            previous: () => this.client.previous(),
            seek: percent => this.seek(percent),
            openUri: uri => this.client.openUri(trackUri(uri)),
        };
    }

    toggleShuffle() {
        this.client.Shuffle = !this.client.Shuffle;
    }

    toggleRepeat() {
        const cycle = {None: 'Playlist', Playlist: 'Track', Track: 'None'};
        this.client.LoopStatus = cycle[this.client.LoopStatus] || 'None';
    }

    changeVolume(delta) {
        this.client.Volume = Math.max(0, Math.min(1, this.client.Volume + delta));
    }

    destroy() {
        this.client.destroy();
        this._seekedCallback = null;
    }
}
