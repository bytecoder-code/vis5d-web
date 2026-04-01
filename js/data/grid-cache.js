// Vis5D Web - Copyright (C) 2026 Bill Heyman (bill@heyman.ai)
// Licensed under the GNU General Public License v2+
// Based on Vis5D by Bill Hibbard et al.
// Simple LRU cache for decompressed grid data

export class GridCache {
    constructor(maxEntries = 64) {
        this.maxEntries = maxEntries;
        this.map = new Map();
    }

    get(key) {
        if (!this.map.has(key)) return null;
        // Move to end (most recently used)
        const val = this.map.get(key);
        this.map.delete(key);
        this.map.set(key, val);
        return val;
    }

    set(key, value) {
        if (this.map.has(key)) {
            this.map.delete(key);
        } else if (this.map.size >= this.maxEntries) {
            // Evict oldest (first key)
            const oldest = this.map.keys().next().value;
            this.map.delete(oldest);
        }
        this.map.set(key, value);
    }

    clear() {
        this.map.clear();
    }
}
