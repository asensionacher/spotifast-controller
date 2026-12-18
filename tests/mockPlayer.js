// SPDX-License-Identifier: GPL-3.0-or-later
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

export const URI = 'spotify:track:0123456789ABCDEFGHIJKL';
export const TRACK_PATH = `/spotifast/Track/t${Array.from(
    new TextEncoder().encode(URI), byte => byte.toString(16).padStart(2, '0')).join('')}`;

const TYPES = {
    Metadata: 'a{sv}', PlaybackStatus: 's', Volume: 'd', Rate: 'd',
    Shuffle: 'b', LoopStatus: 's', Position: 'x', CanControl: 'b',
    CanPlay: 'b', CanPause: 'b', CanGoNext: 'b', CanGoPrevious: 'b', CanSeek: 'b',
};

const XML = `<node><interface name="org.mpris.MediaPlayer2.Player">
    <method name="PlayPause"/><method name="Next"/><method name="Previous"/>
    <method name="OpenUri"><arg type="s" direction="in"/></method>
    <method name="SetPosition"><arg type="o" direction="in"/><arg type="x" direction="in"/></method>
    <signal name="Seeked"><arg type="x"/></signal>
    ${Object.entries(TYPES).map(([name, type]) =>
        `<property name="${name}" type="${type}" access="${
            ['Volume', 'Shuffle', 'LoopStatus'].includes(name) ? 'readwrite' : 'read'}"/>`).join('')}
    </interface></node>`;

export class MockPlayer {
    constructor(name = 'org.mpris.MediaPlayer2.spotifast') {
        this.calls = [];
        this.Metadata = {
            'mpris:trackid': new GLib.Variant('o', TRACK_PATH),
            'mpris:length': new GLib.Variant('x', 180_000_000),
            'xesam:title': new GLib.Variant('s', 'Test Song'),
            'xesam:artist': new GLib.Variant('as', ['Test Artist']),
            'xesam:album': new GLib.Variant('s', 'Test Album'),
            'xesam:url': new GLib.Variant('s', URI),
        };
        this.PlaybackStatus = 'Paused';
        this.Position = 10_000_000;
        this.Rate = 1;
        this.CanControl = true;
        this.CanPlay = true;
        this.CanPause = true;
        this.CanGoNext = true;
        this.CanGoPrevious = true;
        this.CanSeek = true;
        this._volume = 0;
        this._shuffle = false;
        this._loopStatus = 'None';
        this._connection = Gio.DBusConnection.new_for_address_sync(
            GLib.getenv('DBUS_SESSION_BUS_ADDRESS'),
            Gio.DBusConnectionFlags.AUTHENTICATION_CLIENT |
            Gio.DBusConnectionFlags.MESSAGE_BUS_CONNECTION, null, null);
        this._exported = Gio.DBusExportedObject.wrapJSObject(XML, this);
        this._exported.export(this._connection, '/org/mpris/MediaPlayer2');
        this._owner = Gio.bus_own_name_on_connection(this._connection, name,
            Gio.BusNameOwnerFlags.NONE, null, null);
    }

    get Volume() { return this._volume; }
    set Volume(value) {
        this._volume = value;
        this._emit('Volume', value);
    }
    get Shuffle() { return this._shuffle; }
    set Shuffle(value) {
        this._shuffle = value;
        this._emit('Shuffle', value);
    }
    get LoopStatus() { return this._loopStatus; }
    set LoopStatus(value) {
        this._loopStatus = value;
        this._emit('LoopStatus', value);
    }

    _emit(name, value) {
        this._exported.emit_property_changed(name, new GLib.Variant(TYPES[name], value));
    }

    set(name, value) {
        this[name] = value;
        if (!['Volume', 'Shuffle', 'LoopStatus'].includes(name))
            this._emit(name, value);
    }

    PlayPause() { this.calls.push(['PlayPause']); }
    Next() { this.calls.push(['Next']); }
    Previous() { this.calls.push(['Previous']); }
    OpenUri(uri) { this.calls.push(['OpenUri', uri]); }
    SetPosition(track, position) { this.calls.push(['SetPosition', track, position]); }

    seeked(position) {
        this.Position = position;
        this._exported.emit_signal('Seeked', new GLib.Variant('(x)', [position]));
    }

    destroy() {
        Gio.bus_unown_name(this._owner);
        this._exported.unexport();
        this._connection.close_sync(null);
    }
}

export function assert(condition, message) {
    if (!condition)
        throw new Error(message);
}

export function sleep(milliseconds) {
    return new Promise(resolve => {
        GLib.timeout_add(GLib.PRIORITY_DEFAULT, milliseconds, () => {
            resolve();
            return GLib.SOURCE_REMOVE;
        });
    });
}

export async function until(predicate, message) {
    const deadline = GLib.get_monotonic_time() + 5_000_000;
    while (!predicate()) {
        assert(GLib.get_monotonic_time() < deadline, `Timeout: ${message}`);
        await sleep(20);
    }
}
