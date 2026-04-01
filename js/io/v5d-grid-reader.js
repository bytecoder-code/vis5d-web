// Vis5D Web - Copyright (C) 2026 Bill Heyman (bill@heyman.ai)
// Licensed under the GNU General Public License v2+
// Based on Vis5D by Bill Hibbard et al.
// V5D grid data reader — reads and decompresses grid data from an ArrayBuffer

import { MISSING } from '../core/constants.js';

/**
 * Compute the byte position of a grid in the file.
 */
function gridPosition(header, time, varIdx) {
    let pos = header.firstGridPos + time * header.sumGridSizes;
    for (let i = 0; i < varIdx; i++) {
        pos += header.gridSizes[i];
    }
    return pos;
}

/**
 * Read and decompress a grid for a given timestep and variable.
 * Returns a Float32Array of size nr * nc * nl[var].
 * Data layout: grid[level * nr * nc + row * nc + col]
 */
export function readGrid(buffer, header, time, varIdx) {
    const view = new DataView(buffer);
    const nr = header.nr;
    const nc = header.nc;
    const nl = header.nl[varIdx];
    const nrnc = nr * nc;
    const nrncnl = nrnc * nl;
    const compressMode = header.compressMode;

    let pos = gridPosition(header, time, varIdx);

    // Read ga and gb arrays (nl float32 values each)
    const ga = new Float32Array(nl);
    const gb = new Float32Array(nl);
    for (let i = 0; i < nl; i++) {
        ga[i] = view.getFloat32(pos, false);
        pos += 4;
    }
    for (let i = 0; i < nl; i++) {
        gb[i] = view.getFloat32(pos, false);
        pos += 4;
    }

    // Decompress grid data
    const data = new Float32Array(nrncnl);

    if (compressMode === 1) {
        const bytes = new Uint8Array(buffer, pos, nrncnl);
        let p = 0;
        for (let lev = 0; lev < nl; lev++) {
            const a = ga[lev];
            const b = gb[lev];
            for (let i = 0; i < nrnc; i++, p++) {
                if (bytes[p] === 255) {
                    data[p] = MISSING;
                } else {
                    data[p] = bytes[p] * a + b;
                }
            }
        }
    } else if (compressMode === 2) {
        let p = 0;
        for (let lev = 0; lev < nl; lev++) {
            const a = ga[lev];
            const b = gb[lev];
            for (let i = 0; i < nrnc; i++, p++) {
                const val = view.getUint16(pos + p * 2, false); // big-endian
                if (val === 65535) {
                    data[p] = MISSING;
                } else {
                    data[p] = val * a + b;
                }
            }
        }
    } else if (compressMode === 4) {
        for (let i = 0; i < nrncnl; i++) {
            data[i] = view.getFloat32(pos + i * 4, false);
        }
    }

    return data;
}
