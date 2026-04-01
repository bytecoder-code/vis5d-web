// Vis5D Web - Copyright (C) 2026 Bill Heyman (bill@heyman.ai)
// Licensed under the GNU General Public License v2+
// Based on Vis5D by Bill Hibbard et al.
// V5D file header parser — reads the tag-based binary header from an ArrayBuffer

import * as T from '../core/constants.js';

export function parseV5DHeader(buffer) {
    const view = new DataView(buffer);
    let pos = 0;

    function readInt4() {
        const v = view.getInt32(pos, false); // big-endian
        pos += 4;
        return v;
    }
    function readUint4() {
        const v = view.getUint32(pos, false);
        pos += 4;
        return v;
    }
    function readFloat4() {
        const v = view.getFloat32(pos, false);
        pos += 4;
        return v;
    }
    function readBytes(n) {
        const arr = new Uint8Array(buffer, pos, n);
        pos += n;
        return arr;
    }
    function readString(n) {
        const bytes = readBytes(n);
        let str = '';
        for (let i = 0; i < n; i++) {
            if (bytes[i] === 0) break;
            str += String.fromCharCode(bytes[i]);
        }
        return str.trim();
    }
    function skip(n) {
        pos += n;
    }

    // Initialize header with defaults
    const header = {
        numTimes: 0,
        numVars: 0,
        nr: 0,
        nc: 0,
        nl: new Array(T.MAXVARS).fill(0),
        lowLev: new Array(T.MAXVARS).fill(0),
        varNames: [],
        units: [],
        timeStamps: [],
        dateStamps: [],
        minVal: new Array(T.MAXVARS).fill(T.MISSING),
        maxVal: new Array(T.MAXVARS).fill(-T.MISSING),
        compressMode: 1,
        projection: -1,
        projArgs: new Float32Array(T.MAXROWS + T.MAXCOLUMNS + 1),
        verticalSystem: -1,
        vertArgs: new Float32Array(T.MAXLEVELS + 1),
        fileVersion: '',
        firstGridPos: 0,
        gridSizes: new Array(T.MAXVARS).fill(0),
        sumGridSizes: 0,
    };

    // Read file ID
    const id = readUint4();
    const idLen = readInt4();

    if (id === T.TAG_ID && idLen === 0) {
        // v5d format — parse tag-based header
    } else {
        throw new Error(`Not a V5D file (id=0x${id.toString(16)})`);
    }

    let endOfHeader = false;

    while (!endOfHeader) {
        const tag = readInt4();
        const length = readInt4();

        switch (tag) {
            case T.TAG_VERSION:
                header.fileVersion = readString(10);
                break;
            case T.TAG_NUMTIMES:
                header.numTimes = readInt4();
                break;
            case T.TAG_NUMVARS:
                header.numVars = readInt4();
                break;
            case T.TAG_VARNAME: {
                const v = readInt4();
                header.varNames[v] = readString(10);
                break;
            }
            case T.TAG_NR:
                header.nr = readInt4();
                break;
            case T.TAG_NC:
                header.nc = readInt4();
                break;
            case T.TAG_NL: {
                const nl = readInt4();
                for (let i = 0; i < T.MAXVARS; i++) header.nl[i] = nl;
                break;
            }
            case T.TAG_NL_VAR: {
                const v = readInt4();
                header.nl[v] = readInt4();
                break;
            }
            case T.TAG_LOWLEV_VAR: {
                const v = readInt4();
                header.lowLev[v] = readInt4();
                break;
            }
            case T.TAG_TIME: {
                const t = readInt4();
                header.timeStamps[t] = readInt4();
                break;
            }
            case T.TAG_DATE: {
                const t = readInt4();
                header.dateStamps[t] = readInt4();
                break;
            }
            case T.TAG_MINVAL: {
                const v = readInt4();
                header.minVal[v] = readFloat4();
                break;
            }
            case T.TAG_MAXVAL: {
                const v = readInt4();
                header.maxVal[v] = readFloat4();
                break;
            }
            case T.TAG_COMPRESS:
                header.compressMode = readInt4();
                break;
            case T.TAG_UNITS: {
                const v = readInt4();
                header.units[v] = readString(20);
                break;
            }

            // Vertical coordinate system
            case T.TAG_VERTICAL_SYSTEM:
                header.verticalSystem = readInt4();
                break;
            case T.TAG_VERT_ARGS: {
                const numargs = readInt4();
                for (let i = 0; i < numargs; i++) {
                    header.vertArgs[i] = readFloat4();
                }
                break;
            }
            case T.TAG_HEIGHT: {
                const lev = readInt4();
                header.vertArgs[lev] = readFloat4();
                break;
            }
            case T.TAG_BOTTOMBOUND:
                header.vertArgs[0] = readFloat4();
                break;
            case T.TAG_LEVINC:
                header.vertArgs[1] = readFloat4();
                break;

            // Projection
            case T.TAG_PROJECTION:
                header.projection = readInt4();
                break;
            case T.TAG_PROJ_ARGS: {
                const numargs = readInt4();
                for (let i = 0; i < numargs; i++) {
                    header.projArgs[i] = readFloat4();
                }
                break;
            }
            case T.TAG_NORTHBOUND:
                if (header.projection === 0 || header.projection === 1 || header.projection === 4) {
                    header.projArgs[0] = readFloat4();
                } else { skip(4); }
                break;
            case T.TAG_WESTBOUND:
                if (header.projection === 0 || header.projection === 1 || header.projection === 4) {
                    header.projArgs[1] = readFloat4();
                } else { skip(4); }
                break;
            case T.TAG_ROWINC:
                if (header.projection === 0 || header.projection === 1 || header.projection === 4) {
                    header.projArgs[2] = readFloat4();
                } else { skip(4); }
                break;
            case T.TAG_COLINC:
                if (header.projection === 0 || header.projection === 1 || header.projection === 4) {
                    header.projArgs[3] = readFloat4();
                } else if (header.projection === 2) {
                    header.projArgs[5] = readFloat4();
                } else if (header.projection === 3) {
                    header.projArgs[4] = readFloat4();
                } else { skip(4); }
                break;
            case T.TAG_ROWINCKM:
                if (header.projection === 5) {
                    header.projArgs[2] = readFloat4();
                } else { skip(4); }
                break;
            case T.TAG_COLINCKM:
                if (header.projection === 5) {
                    header.projArgs[3] = readFloat4();
                } else { skip(4); }
                break;
            case T.TAG_LAT1:
                if (header.projection === 2) { header.projArgs[0] = readFloat4(); }
                else { skip(4); }
                break;
            case T.TAG_LAT2:
                if (header.projection === 2) { header.projArgs[1] = readFloat4(); }
                else { skip(4); }
                break;
            case T.TAG_POLE_ROW:
                if (header.projection === 2) { header.projArgs[2] = readFloat4(); }
                else { skip(4); }
                break;
            case T.TAG_POLE_COL:
                if (header.projection === 2) { header.projArgs[3] = readFloat4(); }
                else { skip(4); }
                break;
            case T.TAG_CENTLON:
                if (header.projection === 2) { header.projArgs[4] = readFloat4(); }
                else if (header.projection === 3 || header.projection === 5) { header.projArgs[1] = readFloat4(); }
                else if (header.projection === 4) { header.projArgs[5] = readFloat4(); }
                else { skip(4); }
                break;
            case T.TAG_CENTLAT:
                if (header.projection === 3 || header.projection === 5) { header.projArgs[0] = readFloat4(); }
                else if (header.projection === 4) { header.projArgs[4] = readFloat4(); }
                else { skip(4); }
                break;
            case T.TAG_CENTROW:
                if (header.projection === 3) { header.projArgs[2] = readFloat4(); }
                else { skip(4); }
                break;
            case T.TAG_CENTCOL:
                if (header.projection === 3) { header.projArgs[3] = readFloat4(); }
                else { skip(4); }
                break;
            case T.TAG_ROTATION:
                if (header.projection === 4) { header.projArgs[6] = readFloat4(); }
                else { skip(4); }
                break;

            case T.TAG_END:
                endOfHeader = true;
                skip(length);
                break;

            default:
                // Unknown tag — skip it (forward compatible)
                skip(length);
                break;
        }
    }

    // Record where grid data starts
    header.firstGridPos = pos;

    // Compute grid sizes: each grid block = 8*nl (ga+gb floats) + nr*nc*nl*compressMode
    header.sumGridSizes = 0;
    for (let v = 0; v < header.numVars; v++) {
        header.gridSizes[v] = 8 * header.nl[v] + header.nr * header.nc * header.nl[v] * header.compressMode;
        header.sumGridSizes += header.gridSizes[v];
    }

    // Trim arrays to actual sizes
    header.nl = header.nl.slice(0, header.numVars);
    header.lowLev = header.lowLev.slice(0, header.numVars);
    header.minVal = header.minVal.slice(0, header.numVars);
    header.maxVal = header.maxVal.slice(0, header.numVars);
    header.gridSizes = header.gridSizes.slice(0, header.numVars);

    return header;
}
