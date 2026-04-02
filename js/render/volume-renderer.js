// Vis5D Web - Copyright (C) 2026 Bill Heyman (bill@heyman.ai)
// Licensed under the GNU General Public License v2+
// Based on Vis5D by Bill Hibbard et al.
// Volume renderer — slice-based volume rendering using 3D textures
// Supports multiple simultaneous volumes with interleaved back-to-front compositing
// (multi-volume feature inspired by Vis5dPlus)

export class VolumeRenderer {
    constructor(gl) {
        this.gl = gl;
        this.program = this._createProgram();
        this.sliceVAO = null;
        this.sliceBuf = null;
        this.numSlices = 128;

        // Map of active volumes: varIdx -> { volumeTexture, colormapTexture, boxMin, boxMax }
        this.volumes = new Map();

        this._initSliceQuad();
    }

    _initSliceQuad() {
        const gl = this.gl;
        this.sliceVAO = gl.createVertexArray();
        gl.bindVertexArray(this.sliceVAO);

        const quadVerts = new Float32Array([
            -1, -1,  1, -1,  -1, 1,
            -1,  1,  1, -1,   1, 1,
        ]);
        this.sliceBuf = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, this.sliceBuf);
        gl.bufferData(gl.ARRAY_BUFFER, quadVerts, gl.STATIC_DRAW);
        const loc = gl.getAttribLocation(this.program, 'aQuadPos');
        gl.enableVertexAttribArray(loc);
        gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

        gl.bindVertexArray(null);
    }

    /**
     * Add or update a volume for a variable.
     */
    addVolume(varIdx, data, nc, nr, nl, boxMin, boxMax) {
        const gl = this.gl;
        let entry = this.volumes.get(varIdx);
        if (!entry) {
            entry = { volumeTexture: null, colormapTexture: null, boxMin, boxMax };
            this.volumes.set(varIdx, entry);
        }

        if (entry.volumeTexture) gl.deleteTexture(entry.volumeTexture);

        entry.volumeTexture = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_3D, entry.volumeTexture);
        gl.texImage3D(gl.TEXTURE_3D, 0, gl.R8, nc, nr, nl, 0, gl.RED, gl.UNSIGNED_BYTE, data);
        gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_WRAP_R, gl.CLAMP_TO_EDGE);

        entry.boxMin = boxMin;
        entry.boxMax = boxMax;
    }

    /**
     * Set the colormap for a volume variable.
     */
    setColormap(varIdx, cmData) {
        const gl = this.gl;
        let entry = this.volumes.get(varIdx);
        if (!entry) return;

        if (entry.colormapTexture) gl.deleteTexture(entry.colormapTexture);

        entry.colormapTexture = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, entry.colormapTexture);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 256, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, cmData);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    }

    /**
     * Remove a volume for a variable.
     */
    removeVolume(varIdx) {
        const gl = this.gl;
        const entry = this.volumes.get(varIdx);
        if (!entry) return;
        if (entry.volumeTexture) gl.deleteTexture(entry.volumeTexture);
        if (entry.colormapTexture) gl.deleteTexture(entry.colormapTexture);
        this.volumes.delete(varIdx);
    }

    /**
     * Clear all volumes.
     */
    clear() {
        const gl = this.gl;
        for (const entry of this.volumes.values()) {
            if (entry.volumeTexture) gl.deleteTexture(entry.volumeTexture);
            if (entry.colormapTexture) gl.deleteTexture(entry.colormapTexture);
        }
        this.volumes.clear();
    }

    /**
     * Draw all active volumes with interleaved back-to-front compositing.
     * Must be called with blending enabled and depth writes off.
     */
    draw(mvpMatrix, viewMatrix) {
        // Collect ready volumes
        const active = [];
        for (const [varIdx, entry] of this.volumes) {
            if (entry.volumeTexture && entry.colormapTexture) {
                active.push(entry);
            }
        }
        if (active.length === 0) return;

        const gl = this.gl;
        gl.useProgram(this.program);

        // Extract camera forward direction from view matrix
        const viewDirX = -viewMatrix[2];
        const viewDirY = -viewMatrix[6];
        const viewDirZ = -viewMatrix[10];

        gl.uniformMatrix4fv(gl.getUniformLocation(this.program, 'uMVP'), false, mvpMatrix);
        gl.bindVertexArray(this.sliceVAO);
        gl.depthMask(false);

        // Determine dominant slice axis from view direction
        const ax = Math.abs(viewDirX), ay = Math.abs(viewDirY), az = Math.abs(viewDirZ);
        let sliceAxis, sliceSign;
        if (az >= ax && az >= ay) {
            sliceAxis = 2;
            sliceSign = viewDirZ > 0 ? 1 : -1;
        } else if (ay >= ax) {
            sliceAxis = 1;
            sliceSign = viewDirY > 0 ? 1 : -1;
        } else {
            sliceAxis = 0;
            sliceSign = viewDirX > 0 ? 1 : -1;
        }

        gl.uniform1i(gl.getUniformLocation(this.program, 'uSliceAxis'), sliceAxis);
        const uBoxMin = gl.getUniformLocation(this.program, 'uBoxMin');
        const uBoxMax = gl.getUniformLocation(this.program, 'uBoxMax');
        const uSliceT = gl.getUniformLocation(this.program, 'uSliceT');
        const uVolume = gl.getUniformLocation(this.program, 'uVolume');
        const uColormap = gl.getUniformLocation(this.program, 'uColormap');

        const n = this.numSlices;

        if (active.length === 1) {
            // Fast path: single volume, no interleaving needed
            const entry = active[0];
            gl.uniform3f(uBoxMin, entry.boxMin[0], entry.boxMin[1], entry.boxMin[2]);
            gl.uniform3f(uBoxMax, entry.boxMax[0], entry.boxMax[1], entry.boxMax[2]);
            gl.activeTexture(gl.TEXTURE0);
            gl.bindTexture(gl.TEXTURE_3D, entry.volumeTexture);
            gl.uniform1i(uVolume, 0);
            gl.activeTexture(gl.TEXTURE1);
            gl.bindTexture(gl.TEXTURE_2D, entry.colormapTexture);
            gl.uniform1i(uColormap, 1);

            for (let i = 0; i < n; i++) {
                const t = sliceSign > 0 ? i / (n - 1) : 1 - i / (n - 1);
                gl.uniform1f(uSliceT, t);
                gl.drawArrays(gl.TRIANGLES, 0, 6);
            }
        } else {
            // Multi-volume: build interleaved slice list sorted by depth
            // Each slice: { depth, volIdx, t }
            // For correct compositing, we need all slices from all volumes sorted back-to-front
            const slices = [];
            for (let vi = 0; vi < active.length; vi++) {
                const entry = active[vi];
                const bMin = entry.boxMin;
                const bMax = entry.boxMax;
                const axisMin = sliceAxis === 0 ? bMin[0] : sliceAxis === 1 ? bMin[1] : bMin[2];
                const axisMax = sliceAxis === 0 ? bMax[0] : sliceAxis === 1 ? bMax[1] : bMax[2];

                for (let i = 0; i < n; i++) {
                    const t = i / (n - 1);
                    const depth = axisMin + t * (axisMax - axisMin);
                    slices.push({ depth, volIdx: vi, t });
                }
            }

            // Sort back-to-front: if sliceSign > 0, back = low depth; if < 0, back = high depth
            if (sliceSign > 0) {
                slices.sort((a, b) => a.depth - b.depth);
            } else {
                slices.sort((a, b) => b.depth - a.depth);
            }

            // Draw interleaved slices, rebinding textures when volume changes
            let currentVol = -1;
            for (const slice of slices) {
                if (slice.volIdx !== currentVol) {
                    currentVol = slice.volIdx;
                    const entry = active[currentVol];
                    gl.uniform3f(uBoxMin, entry.boxMin[0], entry.boxMin[1], entry.boxMin[2]);
                    gl.uniform3f(uBoxMax, entry.boxMax[0], entry.boxMax[1], entry.boxMax[2]);
                    gl.activeTexture(gl.TEXTURE0);
                    gl.bindTexture(gl.TEXTURE_3D, entry.volumeTexture);
                    gl.uniform1i(uVolume, 0);
                    gl.activeTexture(gl.TEXTURE1);
                    gl.bindTexture(gl.TEXTURE_2D, entry.colormapTexture);
                    gl.uniform1i(uColormap, 1);
                }
                gl.uniform1f(uSliceT, slice.t);
                gl.drawArrays(gl.TRIANGLES, 0, 6);
            }
        }

        gl.bindVertexArray(null);
        gl.depthMask(true);
    }

    _createProgram() {
        const gl = this.gl;

        const vertSrc = `#version 300 es
precision highp float;

in vec2 aQuadPos;

uniform mat4 uMVP;
uniform vec3 uBoxMin;
uniform vec3 uBoxMax;
uniform int uSliceAxis;
uniform float uSliceT; // 0..1 along slice axis

out vec3 vTexCoord3D;

void main() {
    vec3 pos;
    // Map quad position [-1,1] to box face depending on slice axis
    float sliceVal = mix(
        uSliceAxis == 0 ? uBoxMin.x : (uSliceAxis == 1 ? uBoxMin.y : uBoxMin.z),
        uSliceAxis == 0 ? uBoxMax.x : (uSliceAxis == 1 ? uBoxMax.y : uBoxMax.z),
        uSliceT
    );

    if (uSliceAxis == 0) {
        // Slice perpendicular to X
        pos = vec3(sliceVal,
                   mix(uBoxMin.y, uBoxMax.y, aQuadPos.x * 0.5 + 0.5),
                   mix(uBoxMin.z, uBoxMax.z, aQuadPos.y * 0.5 + 0.5));
    } else if (uSliceAxis == 1) {
        // Slice perpendicular to Y
        pos = vec3(mix(uBoxMin.x, uBoxMax.x, aQuadPos.x * 0.5 + 0.5),
                   sliceVal,
                   mix(uBoxMin.z, uBoxMax.z, aQuadPos.y * 0.5 + 0.5));
    } else {
        // Slice perpendicular to Z
        pos = vec3(mix(uBoxMin.x, uBoxMax.x, aQuadPos.x * 0.5 + 0.5),
                   mix(uBoxMin.y, uBoxMax.y, aQuadPos.y * 0.5 + 0.5),
                   sliceVal);
    }

    // Compute 3D texture coordinate (0..1 in each axis)
    vTexCoord3D = (pos - uBoxMin) / (uBoxMax - uBoxMin);

    gl_Position = uMVP * vec4(pos, 1.0);
}`;

        const fragSrc = `#version 300 es
precision highp float;
precision highp sampler3D;

in vec3 vTexCoord3D;

uniform sampler3D uVolume;
uniform sampler2D uColormap;

out vec4 fragColor;

void main() {
    // Discard fragments outside the volume
    if (any(lessThan(vTexCoord3D, vec3(0.0))) || any(greaterThan(vTexCoord3D, vec3(1.0)))) {
        discard;
    }

    float dataVal = texture(uVolume, vTexCoord3D).r;
    vec4 color = texture(uColormap, vec2(dataVal, 0.5));

    // Pre-multiplied alpha for proper blending
    fragColor = vec4(color.rgb * color.a, color.a);
}`;

        const vs = this._compile(gl.VERTEX_SHADER, vertSrc);
        const fs = this._compile(gl.FRAGMENT_SHADER, fragSrc);
        const prog = gl.createProgram();
        gl.attachShader(prog, vs);
        gl.attachShader(prog, fs);
        gl.linkProgram(prog);
        if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
            throw new Error('Volume shader link: ' + gl.getProgramInfoLog(prog));
        }
        return prog;
    }

    _compile(type, src) {
        const gl = this.gl;
        const s = gl.createShader(type);
        gl.shaderSource(s, src);
        gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
            throw new Error('Volume shader: ' + gl.getShaderInfoLog(s));
        }
        return s;
    }
}
