// Vis5D Web - Copyright (C) 2026 Bill Heyman (bill@heyman.ai)
// Licensed under the GNU General Public License v2+
// Based on Vis5D by Bill Hibbard et al.
// Volume renderer — slice-based volume rendering using a 3D texture
// Renders view-aligned slices back-to-front with alpha blending

export class VolumeRenderer {
    constructor(gl) {
        this.gl = gl;
        this.program = this._createProgram();
        this.volumeTexture = null;
        this.colormapTexture = null;
        this.sliceVAO = null;
        this.sliceBuf = null;
        this.numSlices = 128;
        this.visible = false;

        // Volume bounding box in normalized coords
        this.boxMin = [-1, -1, -1];
        this.boxMax = [1, 1, 1];

        this._initSliceQuad();
    }

    _initSliceQuad() {
        const gl = this.gl;
        // A single quad that will be transformed per-slice
        // Positions will be computed in the vertex shader from slice parameters
        this.sliceVAO = gl.createVertexArray();
        gl.bindVertexArray(this.sliceVAO);

        // Unit quad vertices: 2 triangles covering [-1,1] x [-1,1]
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
     * Upload volume data as a 3D texture.
     * @param {Uint8Array} data - normalized 0-255 data, layout: data[level * nr * nc + row * nc + col]
     * @param {number} nc - columns (x)
     * @param {number} nr - rows (y)
     * @param {number} nl - levels (z)
     * @param {Float32Array} boxMin - [xMin, yMin, zMin] in world coords
     * @param {Float32Array} boxMax - [xMax, yMax, zMax] in world coords
     */
    uploadVolume(data, nc, nr, nl, boxMin, boxMax) {
        const gl = this.gl;

        if (this.volumeTexture) gl.deleteTexture(this.volumeTexture);

        this.volumeTexture = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_3D, this.volumeTexture);
        gl.texImage3D(gl.TEXTURE_3D, 0, gl.R8, nc, nr, nl, 0, gl.RED, gl.UNSIGNED_BYTE, data);
        gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_WRAP_R, gl.CLAMP_TO_EDGE);

        this.boxMin = boxMin;
        this.boxMax = boxMax;
    }

    /**
     * Upload a 256x1 RGBA colormap+opacity texture.
     * @param {Uint8Array} cmData - 256*4 RGBA values (alpha encodes opacity)
     */
    uploadColormap(cmData) {
        const gl = this.gl;
        if (this.colormapTexture) gl.deleteTexture(this.colormapTexture);

        this.colormapTexture = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, this.colormapTexture);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 256, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, cmData);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    }

    clear() {
        const gl = this.gl;
        if (this.volumeTexture) { gl.deleteTexture(this.volumeTexture); this.volumeTexture = null; }
        if (this.colormapTexture) { gl.deleteTexture(this.colormapTexture); this.colormapTexture = null; }
        this.visible = false;
    }

    /**
     * Draw the volume. Must be called with blending enabled and depth writes off.
     * @param {Float32Array} mvpMatrix - model-view-projection matrix
     * @param {Float32Array} viewMatrix - view matrix (to extract view direction)
     */
    draw(mvpMatrix, viewMatrix) {
        if (!this.visible || !this.volumeTexture || !this.colormapTexture) return;

        const gl = this.gl;
        gl.useProgram(this.program);

        // Extract camera forward direction from view matrix (3rd row = -forward)
        const viewDirX = -viewMatrix[2];
        const viewDirY = -viewMatrix[6];
        const viewDirZ = -viewMatrix[10];

        // Determine which axis is most aligned with view direction for slicing
        const bMin = this.boxMin;
        const bMax = this.boxMax;

        gl.uniformMatrix4fv(gl.getUniformLocation(this.program, 'uMVP'), false, mvpMatrix);
        gl.uniform3f(gl.getUniformLocation(this.program, 'uBoxMin'), bMin[0], bMin[1], bMin[2]);
        gl.uniform3f(gl.getUniformLocation(this.program, 'uBoxMax'), bMax[0], bMax[1], bMax[2]);

        // Bind 3D volume texture to unit 0
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_3D, this.volumeTexture);
        gl.uniform1i(gl.getUniformLocation(this.program, 'uVolume'), 0);

        // Bind colormap to unit 1
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, this.colormapTexture);
        gl.uniform1i(gl.getUniformLocation(this.program, 'uColormap'), 1);

        // Render slices back-to-front
        // We slice along the axis most perpendicular to the view
        gl.depthMask(false); // don't write depth for transparent slices
        gl.bindVertexArray(this.sliceVAO);

        const n = this.numSlices;
        // Determine slice direction: dot product with each axis
        const ax = Math.abs(viewDirX), ay = Math.abs(viewDirY), az = Math.abs(viewDirZ);

        let sliceAxis, sliceSign;
        if (az >= ax && az >= ay) {
            sliceAxis = 2; // slice along Z
            sliceSign = viewDirZ > 0 ? 1 : -1;
        } else if (ay >= ax) {
            sliceAxis = 1; // slice along Y
            sliceSign = viewDirY > 0 ? 1 : -1;
        } else {
            sliceAxis = 0; // slice along X
            sliceSign = viewDirX > 0 ? 1 : -1;
        }

        gl.uniform1i(gl.getUniformLocation(this.program, 'uSliceAxis'), sliceAxis);

        // Draw slices from back to front
        for (let i = 0; i < n; i++) {
            // t goes from back (0) to front (1) relative to viewer
            const t = sliceSign > 0 ? i / (n - 1) : 1 - i / (n - 1);
            gl.uniform1f(gl.getUniformLocation(this.program, 'uSliceT'), t);
            gl.drawArrays(gl.TRIANGLES, 0, 6);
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
