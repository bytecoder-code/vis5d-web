// Vis5D Web - Copyright (C) 2026 Bill Heyman (bill@heyman.ai)
// Licensed under the GNU General Public License v2+
// Based on Vis5D by Bill Hibbard et al.
// Dataset — wraps a parsed V5D header and its ArrayBuffer

import { readGrid } from '../io/v5d-grid-reader.js';
import { GridCache } from './grid-cache.js';

export class Dataset {
    constructor(header, buffer) {
        this.header = header;
        this.buffer = buffer;
        this.cache = new GridCache(64); // cache up to 64 grids
    }

    getGrid(time, varIdx) {
        const key = `${time}_${varIdx}`;
        let grid = this.cache.get(key);
        if (!grid) {
            grid = readGrid(this.buffer, this.header, time, varIdx);
            this.cache.set(key, grid);
        }
        return grid;
    }

    getMaxNl() {
        return Math.max(...this.header.nl);
    }
}
