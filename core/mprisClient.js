// SPDX-License-Identifier: GPL-3.0-or-later
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

const PATH = '/org/mpris/MediaPlayer2';
const PLAYER = 'org.mpris.MediaPlayer2.Player';
const PROPERTIES = 'org.freedesktop.DBus.Properties';

export class MprisClient {
    constructor(busName, onChange) {
        this.busName = busName;
        this._onChange = onChange;
        this._cancellable = new Gio.Cancellable();
        this._signals = [];
        this._position = 0;
        this._positionTime = GLib.get_monotonic_time();
        this._revision = 0;
        this._destroyed = false;
        this._proxy = new Gio.DBusProxy({
            g_connection: Gio.DBus.session,
            g_name: busName,
            g_object_path: PATH,
            g_interface_name: PLAYER,
            g_flags: Gio.DBusProxyFlags.DO_NOT_AUTO_START,
        });
    }

    async init() {
        await new Promise((resolve, reject) => {
            this._proxy.init_async(GLib.PRIORITY_DEFAULT, this._cancellable, (proxy, result) => {
                try {
                    proxy.init_finish(result);
                    resolve();
                } catch (error) {
                    reject(error);
                }
            });
        });
        if (this._destroyed)
            return;

        this._signals.push(this._proxy.connect('g-properties-changed', (_proxy, changed) => {
            const values = changed.deepUnpack();
            // Freeze the estimate before a pause/rate change takes effect.
            this._samplePosition(this._estimatedPosition());
            this._playing = this.Status === 'Playing';
            this._rate = this.Rate;
            if ('Metadata' in values || 'Position' in values) {
                this._revision++;
                if ('Metadata' in values)
                    this._samplePosition(0);
                if ('Position' in values)
                    this._samplePosition(values.Position.unpack());
                this._refreshPosition();
            }
            this._onChange?.();
        }));
        this._signals.push(this._proxy.connect('notify::g-name-owner', () => {
            this._revision++;
            this._samplePosition(0);
            this._playing = this.Status === 'Playing';
            this._rate = this.Rate;
            this._refreshPosition();
            this._onChange?.();
        }));
        this._signals.push(this._proxy.connect('g-signal', (_proxy, _sender, name, parameters) => {
            if (name !== 'Seeked')
                return;
            const [position] = parameters.deepUnpack();
            this._revision++;
            this._samplePosition(position);
            this._onChange?.(position);
        }));

        this._playing = this.Status === 'Playing';
        this._rate = this.Rate;
        this._samplePosition(this._get('Position', 0));
        this._refreshPosition();
        this._timer = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, 2, () => {
            if (this.available)
                this._refreshPosition();
            return GLib.SOURCE_CONTINUE;
        });
        this._onChange?.();
    }

    get available() {
        return Boolean(this._proxy?.g_name_owner);
    }

    _get(name, fallback) {
        return this.available
            ? this._proxy.get_cached_property(name)?.recursiveUnpack() ?? fallback
            : fallback;
    }

    get Metadata() { return this._get('Metadata', null); }
    get Status() { return this._get('PlaybackStatus', 'Stopped'); }
    get Rate() { return this._get('Rate', 1); }
    get Volume() { return this._get('Volume', 1); }
    set Volume(value) { this._set('Volume', new GLib.Variant('d', value)); }
    get LoopStatus() { return this._get('LoopStatus', 'None'); }
    set LoopStatus(value) { this._set('LoopStatus', new GLib.Variant('s', value)); }
    get Shuffle() { return this._get('Shuffle', false); }
    set Shuffle(value) { this._set('Shuffle', new GLib.Variant('b', value)); }
    get CanSeek() { return this._get('CanSeek', false) && this._get('CanControl', false); }

    get Position() {
        const length = this.Metadata?.['mpris:length'] ?? 0;
        const position = this.available ? this._estimatedPosition() : 0;
        return Math.max(0, length > 0 ? Math.min(length, position) : position);
    }

    _estimatedPosition() {
        const elapsed = this._playing
            ? (GLib.get_monotonic_time() - this._positionTime) * (this._rate ?? 1)
            : 0;
        return this._position + elapsed;
    }

    _samplePosition(position) {
        this._position = position;
        this._positionTime = GLib.get_monotonic_time();
    }

    _refreshPosition() {
        if (!this.available || this._positionPending)
            return;
        this._positionPending = true;
        const revision = this._revision;
        this._call(PROPERTIES, 'Get', new GLib.Variant('(ss)', [PLAYER, 'Position']), result => {
            this._positionPending = false;
            if (result && revision === this._revision) {
                const [value] = result.deepUnpack();
                this._samplePosition(value.unpack());
                this._onChange?.();
            }
        });
    }

    _call(iface, method, parameters = null, callback = null) {
        if (!this.available || this._destroyed)
            return;
        this._proxy.get_connection().call(
            this.busName, PATH, iface, method, parameters, null,
            Gio.DBusCallFlags.NO_AUTO_START, 3000, this._cancellable,
            (connection, result) => {
                let reply = null;
                try {
                    reply = connection.call_finish(result);
                } catch (error) {
                    if (!this._destroyed && this.available)
                        console.warn(`[Spotifast Controller] ${method}: ${error.message}`);
                }
                if (!this._destroyed)
                    callback?.(reply);
            });
    }

    _set(name, value) {
        if (this._get('CanControl', false))
            this._call(PROPERTIES, 'Set', new GLib.Variant('(ssv)', [PLAYER, name, value]));
    }

    seek(trackId, position) {
        if (this.CanSeek && trackId?.startsWith('/') &&
            trackId !== '/org/mpris/MediaPlayer2/TrackList/NoTrack') {
            this._call(PLAYER, 'SetPosition',
                new GLib.Variant('(ox)', [trackId, Math.round(position)]));
        }
    }

    playPause() {
        const capability = this.Status === 'Playing' ? 'CanPause' : 'CanPlay';
        if (this._get('CanControl', false) && this._get(capability, false))
            this._call(PLAYER, 'PlayPause');
    }

    next() {
        if (this._get('CanControl', false) && this._get('CanGoNext', false))
            this._call(PLAYER, 'Next');
    }

    previous() {
        if (this._get('CanControl', false) && this._get('CanGoPrevious', false))
            this._call(PLAYER, 'Previous');
    }

    openUri(uri) {
        if (uri && this._get('CanControl', false))
            this._call(PLAYER, 'OpenUri', new GLib.Variant('(s)', [uri]));
    }

    destroy() {
        if (this._destroyed)
            return;
        this._destroyed = true;
        this._cancellable.cancel();
        if (this._timer)
            GLib.source_remove(this._timer);
        for (const id of this._signals)
            this._proxy.disconnect(id);
        this._signals = [];
        this._proxy = null;
        this._onChange = null;
    }
}
