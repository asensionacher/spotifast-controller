// SPDX-License-Identifier: GPL-3.0-or-later
export class SignalGroup {
    constructor() {
        this._connections = [];
    }

    connect(object, signal, callback) {
        const id = object.connect(signal, callback);
        this._connections.push([object, id]);
        return id;
    }

    destroy() {
        for (const [object, id] of this._connections)
            object.disconnect(id);
        this._connections = [];
    }
}
