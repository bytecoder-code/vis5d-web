// Vis5D Web - Copyright (C) 2026 Bill Heyman (bill@heyman.ai)
// Licensed under the GNU General Public License v2+
// Based on Vis5D by Bill Hibbard et al.
// Simple pub/sub event bus for inter-module communication

class EventBus {
    constructor() {
        this._listeners = new Map();
    }

    on(event, callback) {
        if (!this._listeners.has(event)) {
            this._listeners.set(event, []);
        }
        this._listeners.get(event).push(callback);
        return () => this.off(event, callback);
    }

    off(event, callback) {
        const list = this._listeners.get(event);
        if (list) {
            const idx = list.indexOf(callback);
            if (idx >= 0) list.splice(idx, 1);
        }
    }

    emit(event, data) {
        const list = this._listeners.get(event);
        if (list) {
            for (const cb of list) {
                cb(data);
            }
        }
    }
}

export const bus = new EventBus();
