// Vis5D Web - Copyright (C) 2026 Bill Heyman (bill@heyman.ai)
// Licensed under the GNU General Public License v2+
// Based on Vis5D by Bill Hibbard et al.
// Vertical coordinate system: convert grid level to z-height

export function createVerticalTransform(header) {
    const { verticalSystem, vertArgs } = header;
    const maxNl = Math.max(...header.nl);

    if (verticalSystem === 0 || verticalSystem === 1) {
        // Linear, equally spaced
        // vertArgs[0] = bottom height, vertArgs[1] = increment
        const bottom = vertArgs[0];
        const inc = vertArgs[1];
        return {
            levelToZ(level) {
                return bottom + level * inc;
            },
            getZRange() {
                return [bottom, bottom + (maxNl - 1) * inc];
            },
        };
    }

    if (verticalSystem === 2 || verticalSystem === 3) {
        // Non-uniform: vertArgs[i] = height (or pressure converted to height) at level i
        return {
            levelToZ(level) {
                const lo = Math.floor(level);
                const hi = Math.ceil(level);
                if (lo === hi || hi >= maxNl) return vertArgs[Math.min(lo, maxNl - 1)];
                const frac = level - lo;
                return vertArgs[lo] * (1 - frac) + vertArgs[hi] * frac;
            },
            getZRange() {
                return [vertArgs[0], vertArgs[maxNl - 1]];
            },
        };
    }

    // Fallback: level index as z
    return {
        levelToZ(level) { return level; },
        getZRange() { return [0, maxNl - 1]; },
    };
}
