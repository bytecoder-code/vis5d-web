// Vis5D Web - Copyright (C) 2026 Bill Heyman (bill@heyman.ai)
// Licensed under the GNU General Public License v2+
// Based on Vis5D by Bill Hibbard et al.
// V5D file format constants

// File identification tag: hex encoding of "V5D\n"
export const TAG_ID = 0x5635440a;

// Header tags
export const TAG_VERSION = 1000;
export const TAG_NUMTIMES = 1001;
export const TAG_NUMVARS = 1002;
export const TAG_VARNAME = 1003;
export const TAG_NR = 1004;
export const TAG_NC = 1005;
export const TAG_NL = 1006;
export const TAG_NL_VAR = 1007;
export const TAG_LOWLEV_VAR = 1008;
export const TAG_TIME = 1010;
export const TAG_DATE = 1011;
export const TAG_MINVAL = 1012;
export const TAG_MAXVAL = 1013;
export const TAG_COMPRESS = 1014;
export const TAG_UNITS = 1015;

// Vertical coordinate system tags
export const TAG_VERTICAL_SYSTEM = 2000;
export const TAG_VERT_ARGS = 2100;
export const TAG_BOTTOMBOUND = 2001;
export const TAG_LEVINC = 2002;
export const TAG_HEIGHT = 2003;

// Projection tags
export const TAG_PROJECTION = 3000;
export const TAG_PROJ_ARGS = 3100;
export const TAG_NORTHBOUND = 3001;
export const TAG_WESTBOUND = 3002;
export const TAG_ROWINC = 3003;
export const TAG_COLINC = 3004;
export const TAG_LAT1 = 3005;
export const TAG_LAT2 = 3006;
export const TAG_POLE_ROW = 3007;
export const TAG_POLE_COL = 3008;
export const TAG_CENTLON = 3009;
export const TAG_CENTLAT = 3010;
export const TAG_CENTROW = 3011;
export const TAG_CENTCOL = 3012;
export const TAG_ROTATION = 3013;
export const TAG_ROWINCKM = 3014;
export const TAG_COLINCKM = 3015;

export const TAG_END = 9999;

// Missing data sentinel
export const MISSING = 1.0e35;
export const IS_MISSING = (x) => x >= 1.0e30;

// Limits (raised to match Vis5dPlus for large dataset support)
export const MAXVARS = 200;
export const MAXTIMES = 1000;
export const MAXROWS = 1000;
export const MAXCOLUMNS = 1600;
export const MAXLEVELS = 600;

// Stream/wind density bounds (from Vis5dPlus)
export const MINSTREAMDENSITY = 0.001;
export const MAXSTREAMDENSITY = 10.0;
export const MAXSTREAMSTEPS = 2000;

// Pressure/height conversion constants (from v5d.c)
export const DEFAULT_LOG_SCALE = 1012.5;
export const DEFAULT_LOG_EXP = -7.2;

export function pressureToHeight(pressure) {
    return DEFAULT_LOG_EXP * Math.log(pressure / DEFAULT_LOG_SCALE);
}

export function heightToPressure(height) {
    return DEFAULT_LOG_SCALE * Math.exp(height / DEFAULT_LOG_EXP);
}
