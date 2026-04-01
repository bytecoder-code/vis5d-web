// Vis5D Web - Copyright (C) 2026 Bill Heyman (bill@heyman.ai)
// Licensed under the GNU General Public License v2+
// Based on Vis5D by Bill Hibbard et al.
// Map projection: convert grid (row, col) to world (x, y) coordinates
// Supports projection types -1 through 5

export function createProjection(header) {
    const { projection, projArgs, nr, nc } = header;

    switch (projection) {
        case 0: return rectilinear(projArgs, nr, nc);
        case 1: return cylindricalEquidistant(projArgs, nr, nc);
        case 2: return lambertConformal(projArgs, nr, nc);
        case 3: return polarStereographic(projArgs, nr, nc);
        case 4: return rotatedEquidistant(projArgs, nr, nc);
        case 5: return mercator(projArgs, nr, nc);
        case -1: return genericNonUniform(projArgs, nr, nc);
        default: return fallback(nr, nc);
    }
}

// Type 0: Generic rectilinear
function rectilinear(p, nr, nc) {
    const yOrigin = p[0], xOrigin = p[1], rowInc = p[2], colInc = p[3];
    return {
        gridToXY(row, col) {
            return [xOrigin + col * colInc, yOrigin - row * rowInc];
        },
        getNormalizationParams() {
            return computeBounds(nr, nc, (r, c) => [xOrigin + c * colInc, yOrigin - r * rowInc]);
        },
    };
}

// Type 1: Cylindrical equidistant (lat/lon)
function cylindricalEquidistant(p, nr, nc) {
    const northLat = p[0], westLon = p[1], latInc = p[2], lonInc = p[3];
    return {
        gridToXY(row, col) {
            return [-(westLon - col * lonInc), northLat - row * latInc];
        },
        getNormalizationParams() {
            return computeBounds(nr, nc, (r, c) => [-(westLon - c * lonInc), northLat - r * latInc]);
        },
    };
}

// Type 2: Lambert conformal conic
// ProjArgs: [0]=Lat1, [1]=Lat2, [2]=PoleRow, [3]=PoleCol, [4]=CentralLon, [5]=ColInc(km)
function lambertConformal(p, nr, nc) {
    const lat1 = p[0] * Math.PI / 180;
    const lat2 = p[1] * Math.PI / 180;
    const poleRow = p[2], poleCol = p[3];
    const centralLon = p[4] * Math.PI / 180;
    const colIncKm = p[5];

    // Cone constant
    const n = (lat1 === lat2)
        ? Math.sin(lat1)
        : Math.log(Math.cos(lat1) / Math.cos(lat2)) /
          Math.log(Math.tan(Math.PI / 4 + lat2 / 2) / Math.tan(Math.PI / 4 + lat1 / 2));

    return {
        gridToXY(row, col) {
            const x = (col - poleCol) * colIncKm;
            const y = (poleRow - row) * colIncKm;
            return [x, y];
        },
        getNormalizationParams() {
            return computeBounds(nr, nc, (r, c) => [(c - poleCol) * colIncKm, (poleRow - r) * colIncKm]);
        },
    };
}

// Type 3: Polar stereographic
// ProjArgs: [0]=CenterLat, [1]=CenterLon, [2]=CenterRow, [3]=CenterCol, [4]=ColInc(km)
function polarStereographic(p, nr, nc) {
    const centerRow = p[2], centerCol = p[3], colIncKm = p[4];

    return {
        gridToXY(row, col) {
            const x = (col - centerCol) * colIncKm;
            const y = (centerRow - row) * colIncKm;
            return [x, y];
        },
        getNormalizationParams() {
            return computeBounds(nr, nc, (r, c) => [(c - centerCol) * colIncKm, (centerRow - r) * colIncKm]);
        },
    };
}

// Type 4: Rotated equidistant
// ProjArgs: [0]=RotLat0, [1]=RotLon0, [2]=LatInc, [3]=LonInc, [4]=EarthLat0, [5]=EarthLon0, [6]=Rotation
function rotatedEquidistant(p, nr, nc) {
    const rotLat0 = p[0], rotLon0 = p[1], latInc = p[2], lonInc = p[3];

    return {
        gridToXY(row, col) {
            const lat = rotLat0 - row * latInc;
            const lon = rotLon0 + col * lonInc;
            return [lon, lat];
        },
        getNormalizationParams() {
            return computeBounds(nr, nc, (r, c) => [rotLon0 + c * lonInc, rotLat0 - r * latInc]);
        },
    };
}

// Type 5: Mercator
// ProjArgs: [0]=CenterLat, [1]=CenterLon, [2]=RowIncKm, [3]=ColIncKm
function mercator(p, nr, nc) {
    const centerLat = p[0], centerLon = p[1], rowIncKm = p[2], colIncKm = p[3];
    const centerRow = (nr - 1) / 2, centerCol = (nc - 1) / 2;

    return {
        gridToXY(row, col) {
            const x = (col - centerCol) * colIncKm;
            const y = (centerRow - row) * rowIncKm;
            return [x, y];
        },
        getNormalizationParams() {
            return computeBounds(nr, nc, (r, c) => [(c - centerCol) * colIncKm, (centerRow - r) * rowIncKm]);
        },
    };
}

// Type -1: Generic non-uniform (explicit coordinate arrays)
// ProjArgs: [0..Nr-1] = row coordinates, [Nr..Nr+Nc-1] = column coordinates
function genericNonUniform(p, nr, nc) {
    return {
        gridToXY(row, col) {
            // Interpolate for fractional coords
            const r0 = Math.floor(row), r1 = Math.min(r0 + 1, nr - 1);
            const c0 = Math.floor(col), c1 = Math.min(c0 + 1, nc - 1);
            const fr = row - r0, fc = col - c0;
            const y = p[r0] * (1 - fr) + p[r1] * fr;
            const x = p[nr + c0] * (1 - fc) + p[nr + c1] * fc;
            return [x, y];
        },
        getNormalizationParams() {
            let xMin = Infinity, xMax = -Infinity, yMin = Infinity, yMax = -Infinity;
            for (let i = 0; i < nr; i++) {
                if (p[i] < yMin) yMin = p[i];
                if (p[i] > yMax) yMax = p[i];
            }
            for (let i = 0; i < nc; i++) {
                if (p[nr + i] < xMin) xMin = p[nr + i];
                if (p[nr + i] > xMax) xMax = p[nr + i];
            }
            return { xMin, xMax, yMin, yMax };
        },
    };
}

// Fallback: simple grid indices
function fallback(nr, nc) {
    return {
        gridToXY(row, col) {
            return [col, nr - 1 - row];
        },
        getNormalizationParams() {
            return { xMin: 0, xMax: nc - 1, yMin: 0, yMax: nr - 1 };
        },
    };
}

// Compute bounding box by evaluating corners + edges
function computeBounds(nr, nc, gridToXY) {
    let xMin = Infinity, xMax = -Infinity, yMin = Infinity, yMax = -Infinity;
    const corners = [[0, 0], [0, nc - 1], [nr - 1, 0], [nr - 1, nc - 1]];
    for (const [r, c] of corners) {
        const [x, y] = gridToXY(r, c);
        if (x < xMin) xMin = x; if (x > xMax) xMax = x;
        if (y < yMin) yMin = y; if (y > yMax) yMax = y;
    }
    return { xMin, xMax, yMin, yMax };
}
