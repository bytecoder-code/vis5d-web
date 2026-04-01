// Vis5D Web - Copyright (C) 2026 Bill Heyman (bill@heyman.ai)
// Licensed under the GNU General Public License v2+
// Based on Vis5D by Bill Hibbard et al.
// Contour line computation — runs in a WebWorker
// Marching squares algorithm for 2D contour extraction

const MISSING_THRESHOLD = 1.0e30;

function marchingSquares(data, width, height, isoLevel) {
    const segments = []; // flat array of [x1,y1, x2,y2, ...]

    function val(r, c) {
        return data[r * width + c];
    }

    function lerp(v1, v2, r1, c1, r2, c2) {
        if (Math.abs(v1 - v2) < 1e-12) return [(r1 + r2) / 2, (c1 + c2) / 2];
        const t = (isoLevel - v1) / (v2 - v1);
        return [r1 + t * (r2 - r1), c1 + t * (c2 - c1)];
    }

    for (let r = 0; r < height - 1; r++) {
        for (let c = 0; c < width - 1; c++) {
            const v00 = val(r, c);
            const v10 = val(r + 1, c);
            const v11 = val(r + 1, c + 1);
            const v01 = val(r, c + 1);

            if (v00 >= MISSING_THRESHOLD || v10 >= MISSING_THRESHOLD ||
                v11 >= MISSING_THRESHOLD || v01 >= MISSING_THRESHOLD) continue;

            // Determine cell case (4-bit index)
            let caseIdx = 0;
            if (v00 >= isoLevel) caseIdx |= 1;
            if (v01 >= isoLevel) caseIdx |= 2;
            if (v11 >= isoLevel) caseIdx |= 4;
            if (v10 >= isoLevel) caseIdx |= 8;

            if (caseIdx === 0 || caseIdx === 15) continue;

            // Edge midpoints: top(0-1), right(1-2), bottom(2-3), left(3-0)
            // Vertices: 0=TL(r,c), 1=TR(r,c+1), 2=BR(r+1,c+1), 3=BL(r+1,c)
            const top = lerp(v00, v01, r, c, r, c + 1);
            const right = lerp(v01, v11, r, c + 1, r + 1, c + 1);
            const bottom = lerp(v10, v11, r + 1, c, r + 1, c + 1);
            const left = lerp(v00, v10, r, c, r + 1, c);

            function addSeg(a, b) {
                segments.push(a[0], a[1], b[0], b[1]);
            }

            switch (caseIdx) {
                case 1: case 14: addSeg(top, left); break;
                case 2: case 13: addSeg(top, right); break;
                case 3: case 12: addSeg(left, right); break;
                case 4: case 11: addSeg(right, bottom); break;
                case 5:
                    // Saddle — use average to decide
                    if ((v00 + v01 + v10 + v11) / 4 >= isoLevel) {
                        addSeg(top, right); addSeg(bottom, left);
                    } else {
                        addSeg(top, left); addSeg(bottom, right);
                    }
                    break;
                case 6: case 9: addSeg(top, bottom); break;
                case 7: case 8: addSeg(left, bottom); break;
                case 10:
                    if ((v00 + v01 + v10 + v11) / 4 >= isoLevel) {
                        addSeg(top, left); addSeg(bottom, right);
                    } else {
                        addSeg(top, right); addSeg(bottom, left);
                    }
                    break;
            }
        }
    }

    return new Float32Array(segments);
}

function computeContours(data, width, height, minVal, maxVal, numLevels) {
    const allSegments = [];
    const interval = (maxVal - minVal) / (numLevels + 1);

    for (let i = 1; i <= numLevels; i++) {
        const isoLevel = minVal + i * interval;
        const segs = marchingSquares(data, width, height, isoLevel);
        if (segs.length > 0) {
            allSegments.push({ level: isoLevel, segments: segs });
        }
    }

    return allSegments;
}

self.onmessage = function(e) {
    const { type, id } = e.data;

    if (type === 'compute-contours') {
        const { data, width, height, minVal, maxVal, numLevels } = e.data;
        const result = computeContours(data, width, height, minVal, maxVal, numLevels);

        // Flatten for transfer
        let totalLen = 0;
        for (const r of result) totalLen += r.segments.length;
        const allSegs = new Float32Array(totalLen);
        const levelInfo = [];
        let offset = 0;
        for (const r of result) {
            allSegs.set(r.segments, offset);
            levelInfo.push({ level: r.level, offset, count: r.segments.length });
            offset += r.segments.length;
        }

        self.postMessage(
            { type: 'contour-result', id, segments: allSegs, levelInfo },
            [allSegs.buffer],
        );
    }
};
