// Vis5D Web - Copyright (C) 2026 Bill Heyman (bill@heyman.ai)
// Licensed under the GNU General Public License v2+
// Based on Vis5D by Bill Hibbard et al.
// Arcball camera with rotation, zoom, and pan

export class Camera {
    constructor(canvas) {
        this.canvas = canvas;
        this.rotX = -0.5;  // pitch
        this.rotY = 0.5;   // yaw
        this.zoom = 2.5;
        this.panX = 0;
        this.panY = 0;

        this._dragging = false;
        this._panning = false;
        this._lastX = 0;
        this._lastY = 0;

        canvas.addEventListener('mousedown', (e) => this._onMouseDown(e));
        canvas.addEventListener('mousemove', (e) => this._onMouseMove(e));
        canvas.addEventListener('mouseup', () => this._onMouseUp());
        canvas.addEventListener('mouseleave', () => this._onMouseUp());
        canvas.addEventListener('wheel', (e) => this._onWheel(e), { passive: false });
        canvas.addEventListener('contextmenu', (e) => e.preventDefault());

        // Touch support
        canvas.addEventListener('touchstart', (e) => this._onTouchStart(e), { passive: false });
        canvas.addEventListener('touchmove', (e) => this._onTouchMove(e), { passive: false });
        canvas.addEventListener('touchend', () => this._onMouseUp());
    }

    _onMouseDown(e) {
        if (e.button === 0) {
            this._dragging = true;
        } else if (e.button === 2) {
            this._panning = true;
        }
        this._lastX = e.clientX;
        this._lastY = e.clientY;
    }

    _onMouseMove(e) {
        const dx = e.clientX - this._lastX;
        const dy = e.clientY - this._lastY;
        this._lastX = e.clientX;
        this._lastY = e.clientY;

        if (this._dragging) {
            this.rotY += dx * 0.005;
            this.rotX += dy * 0.005;
            this.rotX = Math.max(-Math.PI / 2, Math.min(Math.PI / 2, this.rotX));
            this._changed = true;
        }
        if (this._panning) {
            this.panX += dx * 0.003 * this.zoom;
            this.panY -= dy * 0.003 * this.zoom;
            this._changed = true;
        }
    }

    _onMouseUp() {
        this._dragging = false;
        this._panning = false;
    }

    _onWheel(e) {
        e.preventDefault();
        this.zoom *= 1 + e.deltaY * 0.001;
        this.zoom = Math.max(0.1, Math.min(50, this.zoom));
        this._changed = true;
    }

    _onTouchStart(e) {
        e.preventDefault();
        if (e.touches.length === 1) {
            this._dragging = true;
            this._lastX = e.touches[0].clientX;
            this._lastY = e.touches[0].clientY;
        }
    }

    _onTouchMove(e) {
        e.preventDefault();
        if (e.touches.length === 1 && this._dragging) {
            const dx = e.touches[0].clientX - this._lastX;
            const dy = e.touches[0].clientY - this._lastY;
            this._lastX = e.touches[0].clientX;
            this._lastY = e.touches[0].clientY;
            this.rotY += dx * 0.005;
            this.rotX += dy * 0.005;
            this.rotX = Math.max(-Math.PI / 2, Math.min(Math.PI / 2, this.rotX));
            this._changed = true;
        }
    }

    getViewMatrix() {
        return lookAtFromAngles(this.rotX, this.rotY, this.zoom, this.panX, this.panY);
    }
}

// Build a view matrix from spherical angles using a proper lookAt construction
function lookAtFromAngles(pitch, yaw, distance, panX, panY) {
    const cp = Math.cos(pitch), sp = Math.sin(pitch);
    const cy = Math.cos(yaw), sy = Math.sin(yaw);

    // Eye position on a sphere around the origin
    const eyeX = distance * cp * sy;
    const eyeY = distance * sp;
    const eyeZ = distance * cp * cy;

    // z-axis of camera = normalize(eye - target), target = (0,0,0)
    const zLen = Math.sqrt(eyeX * eyeX + eyeY * eyeY + eyeZ * eyeZ) || 1;
    const zx = eyeX / zLen, zy = eyeY / zLen, zz = eyeZ / zLen;

    // x-axis = normalize(worldUp × z), worldUp = (0, 1, 0)
    // cross(up, z) = (up.y*z.z - up.z*z.y, up.z*z.x - up.x*z.z, up.x*z.y - up.y*z.x)
    //             = (zz, 0, -zx)  (since up = 0,1,0)
    let xx = zz, xy = 0, xz = -zx;
    const xLen = Math.sqrt(xx * xx + xz * xz) || 1;
    xx /= xLen; xz /= xLen;

    // y-axis = z × x
    const yx = zy * xz - zz * xy;
    const yy = zz * xx - zx * xz;
    const yz = zx * xy - zy * xx;

    // Apply pan offset to eye position
    const px = eyeX - xx * panX - yx * panY;
    const py = eyeY - xy * panX - yy * panY;
    const pz = eyeZ - xz * panX - yz * panY;

    // View matrix (column-major for WebGL)
    return new Float32Array([
        xx,  yx,  zx,  0,
        xy,  yy,  zy,  0,
        xz,  yz,  zz,  0,
        -(xx * px + xy * py + xz * pz),
        -(yx * px + yy * py + yz * pz),
        -(zx * px + zy * py + zz * pz),
        1,
    ]);
}

// Perspective projection matrix (column-major)
export function perspectiveMatrix(fovY, aspect, near, far) {
    const f = 1.0 / Math.tan(fovY / 2);
    const nf = 1 / (near - far);
    return new Float32Array([
        f / aspect, 0, 0, 0,
        0, f, 0, 0,
        0, 0, (far + near) * nf, -1,
        0, 0, 2 * far * near * nf, 0,
    ]);
}

// Multiply two 4x4 matrices (column-major)
export function mat4Multiply(a, b) {
    const out = new Float32Array(16);
    for (let i = 0; i < 4; i++) {
        for (let j = 0; j < 4; j++) {
            out[j * 4 + i] =
                a[0 * 4 + i] * b[j * 4 + 0] +
                a[1 * 4 + i] * b[j * 4 + 1] +
                a[2 * 4 + i] * b[j * 4 + 2] +
                a[3 * 4 + i] * b[j * 4 + 3];
        }
    }
    return out;
}

// Invert a 4x4 matrix and transpose (for normal matrix)
export function mat4NormalMatrix(m) {
    // Extract upper-left 3x3 from model-view, invert-transpose
    const a00 = m[0], a01 = m[1], a02 = m[2];
    const a10 = m[4], a11 = m[5], a12 = m[6];
    const a20 = m[8], a21 = m[9], a22 = m[10];

    const det = a00 * (a11 * a22 - a12 * a21) -
                a01 * (a10 * a22 - a12 * a20) +
                a02 * (a10 * a21 - a11 * a20);
    const id = 1.0 / det;

    // Inverse transpose packed into 4x4 (for uniform mat4)
    return new Float32Array([
        (a11 * a22 - a12 * a21) * id,
        (a02 * a21 - a01 * a22) * id,
        (a01 * a12 - a02 * a11) * id,
        0,
        (a12 * a20 - a10 * a22) * id,
        (a00 * a22 - a02 * a20) * id,
        (a02 * a10 - a00 * a12) * id,
        0,
        (a10 * a21 - a11 * a20) * id,
        (a01 * a20 - a00 * a21) * id,
        (a00 * a11 - a01 * a10) * id,
        0,
        0, 0, 0, 1,
    ]);
}
