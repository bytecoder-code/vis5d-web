// Vis5D Web - Copyright (C) 2026 Bill Heyman (bill@heyman.ai)
// Licensed under the GNU General Public License v2+
// Based on Vis5D by Bill Hibbard et al.
// Colormap generation — creates 256-entry RGBA lookup tables

/**
 * Generate a colormap as Uint8Array(256 * 4).
 * @param {string} name - 'rainbow', 'thermal', 'cool-warm', 'grayscale'
 * @returns {Uint8Array} 256 RGBA entries
 */
export function generateColormap(name = 'rainbow') {
    const data = new Uint8Array(256 * 4);
    for (let i = 0; i < 256; i++) {
        const t = i / 255;
        let r, g, b;

        switch (name) {
            case 'rainbow':
                [r, g, b] = hsvToRgb((1 - t) * 0.7, 1, 1);
                break;
            case 'thermal':
                r = Math.min(1, t * 2);
                g = Math.max(0, Math.min(1, (t - 0.25) * 2));
                b = Math.max(0, (t - 0.5) * 2);
                break;
            case 'cool-warm':
                r = t;
                g = 1 - Math.abs(t * 2 - 1);
                b = 1 - t;
                break;
            case 'grayscale':
            default:
                r = g = b = t;
                break;
        }

        const offset = i * 4;
        data[offset] = Math.round(r * 255);
        data[offset + 1] = Math.round(g * 255);
        data[offset + 2] = Math.round(b * 255);
        data[offset + 3] = 255;
    }
    return data;
}

function hsvToRgb(h, s, v) {
    const i = Math.floor(h * 6);
    const f = h * 6 - i;
    const p = v * (1 - s);
    const q = v * (1 - f * s);
    const t = v * (1 - (1 - f) * s);
    switch (i % 6) {
        case 0: return [v, t, p];
        case 1: return [q, v, p];
        case 2: return [p, v, t];
        case 3: return [p, q, v];
        case 4: return [t, p, v];
        case 5: return [v, p, q];
    }
}

/**
 * Generate a colormap that maps a sub-range of data values to the full color ramp.
 * Inspired by Vis5dPlus MINFUNC/MAXFUNC color table extension.
 * @param {string} name - colormap name
 * @param {number} dataMin - actual data minimum
 * @param {number} dataMax - actual data maximum
 * @param {number} mapMin - lower bound of color mapping range
 * @param {number} mapMax - upper bound of color mapping range
 * @returns {Uint8Array} 256 RGBA entries
 */
export function generateMappedColormap(name, dataMin, dataMax, mapMin, mapMax) {
    const base = generateColormap(name);
    if (mapMin >= mapMax) return base;

    const dataRange = dataMax - dataMin || 1;
    const mapped = new Uint8Array(256 * 4);

    for (let i = 0; i < 256; i++) {
        const dataVal = dataMin + (i / 255) * dataRange;
        // Map the data value to a position in the colormap based on the mapping range
        const t = (dataVal - mapMin) / (mapMax - mapMin);
        const cmIdx = Math.max(0, Math.min(255, Math.round(t * 255)));
        const srcOff = cmIdx * 4;
        const dstOff = i * 4;
        mapped[dstOff] = base[srcOff];
        mapped[dstOff + 1] = base[srcOff + 1];
        mapped[dstOff + 2] = base[srcOff + 2];
        mapped[dstOff + 3] = (t < 0 || t > 1) ? 0 : base[srcOff + 3]; // transparent outside range
    }

    return mapped;
}

/**
 * Map a scalar value to a colormap index (0-255).
 */
export function scalarToIndex(value, minVal, maxVal) {
    if (maxVal === minVal) return 128;
    const t = (value - minVal) / (maxVal - minVal);
    return Math.max(0, Math.min(255, Math.round(t * 255)));
}

export const COLORMAP_NAMES = ['rainbow', 'thermal', 'cool-warm', 'grayscale'];
