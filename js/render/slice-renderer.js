// Vis5D Web - Copyright (C) 2026 Bill Heyman (bill@heyman.ai)
// Licensed under the GNU General Public License v2+
// Based on Vis5D by Bill Hibbard et al.
// Slice renderer — renders colored horizontal and vertical slices
// Uses a data texture + colormap texture for color lookup in the shader

export class SliceRenderer {
    constructor(gl) {
        this.gl = gl;
        this.program = this._createProgram();
        this.slices = []; // { vao, vertexCount, dataTexture, colormapTexture, opacity, buf }
        this.colormapTextures = new Map();
    }

    /**
     * Upload a colored slice.
     * @param {Float32Array} positions - vertex positions [x,y,z, x,y,z, ...] (grid of quads)
     * @param {Float32Array} texCoords - UV coordinates [u,v, u,v, ...]
     * @param {Uint16Array} indices - triangle indices
     * @param {Uint8Array} dataPixels - nr x nc single-channel data (0-255 mapped)
     * @param {number} dataWidth - width of data texture
     * @param {number} dataHeight - height of data texture
     * @param {Uint8Array} colormapData - 256x1 RGBA colormap
     * @param {number} opacity
     */
    upload(positions, texCoords, indices, dataPixels, dataWidth, dataHeight, colormapData, opacity = 1.0) {
        const gl = this.gl;

        const vao = gl.createVertexArray();
        gl.bindVertexArray(vao);

        // Position buffer
        const posBuf = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, posBuf);
        gl.bufferData(gl.ARRAY_BUFFER, positions, gl.STATIC_DRAW);
        const posLoc = gl.getAttribLocation(this.program, 'aPosition');
        gl.enableVertexAttribArray(posLoc);
        gl.vertexAttribPointer(posLoc, 3, gl.FLOAT, false, 0, 0);

        // TexCoord buffer
        const tcBuf = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, tcBuf);
        gl.bufferData(gl.ARRAY_BUFFER, texCoords, gl.STATIC_DRAW);
        const tcLoc = gl.getAttribLocation(this.program, 'aTexCoord');
        gl.enableVertexAttribArray(tcLoc);
        gl.vertexAttribPointer(tcLoc, 2, gl.FLOAT, false, 0, 0);

        // Index buffer
        const idxBuf = gl.createBuffer();
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, idxBuf);
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);

        gl.bindVertexArray(null);

        // Data texture (R8 — single channel, 0-255)
        const dataTex = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, dataTex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, dataWidth, dataHeight, 0, gl.RED, gl.UNSIGNED_BYTE, dataPixels);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

        // Colormap texture (256x1 RGBA)
        const cmTex = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, cmTex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 256, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, colormapData);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

        const slice = {
            vao, indexCount: indices.length,
            dataTexture: dataTex, colormapTexture: cmTex,
            opacity,
            posBuf, tcBuf, idxBuf,
        };
        this.slices.push(slice);
        return slice;
    }

    clear() {
        const gl = this.gl;
        for (const s of this.slices) {
            gl.deleteVertexArray(s.vao);
            gl.deleteBuffer(s.posBuf);
            gl.deleteBuffer(s.tcBuf);
            gl.deleteBuffer(s.idxBuf);
            gl.deleteTexture(s.dataTexture);
            gl.deleteTexture(s.colormapTexture);
        }
        this.slices = [];
    }

    draw(mvpMatrix) {
        const gl = this.gl;
        if (this.slices.length === 0) return;

        gl.useProgram(this.program);
        gl.uniformMatrix4fv(gl.getUniformLocation(this.program, 'uMVP'), false, mvpMatrix);

        for (const slice of this.slices) {
            gl.uniform1f(gl.getUniformLocation(this.program, 'uOpacity'), slice.opacity);

            // Bind data texture to unit 0
            gl.activeTexture(gl.TEXTURE0);
            gl.bindTexture(gl.TEXTURE_2D, slice.dataTexture);
            gl.uniform1i(gl.getUniformLocation(this.program, 'uData'), 0);

            // Bind colormap texture to unit 1
            gl.activeTexture(gl.TEXTURE1);
            gl.bindTexture(gl.TEXTURE_2D, slice.colormapTexture);
            gl.uniform1i(gl.getUniformLocation(this.program, 'uColormap'), 1);

            gl.bindVertexArray(slice.vao);
            gl.drawElements(gl.TRIANGLES, slice.indexCount, gl.UNSIGNED_INT, 0);
        }

        gl.bindVertexArray(null);
    }

    _createProgram() {
        const gl = this.gl;

        const vertSrc = `#version 300 es
precision highp float;
in vec3 aPosition;
in vec2 aTexCoord;
uniform mat4 uMVP;
out vec2 vTexCoord;
void main() {
    vTexCoord = aTexCoord;
    gl_Position = uMVP * vec4(aPosition, 1.0);
}`;

        const fragSrc = `#version 300 es
precision highp float;
in vec2 vTexCoord;
uniform sampler2D uData;
uniform sampler2D uColormap;
uniform float uOpacity;
out vec4 fragColor;
void main() {
    float dataVal = texture(uData, vTexCoord).r;
    vec4 color = texture(uColormap, vec2(dataVal, 0.5));
    fragColor = vec4(color.rgb, color.a * uOpacity);
}`;

        const vs = this._compile(gl.VERTEX_SHADER, vertSrc);
        const fs = this._compile(gl.FRAGMENT_SHADER, fragSrc);
        const prog = gl.createProgram();
        gl.attachShader(prog, vs);
        gl.attachShader(prog, fs);
        gl.linkProgram(prog);
        if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
            throw new Error('Slice shader link: ' + gl.getProgramInfoLog(prog));
        }
        return prog;
    }

    _compile(type, src) {
        const gl = this.gl;
        const s = gl.createShader(type);
        gl.shaderSource(s, src);
        gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
            throw new Error('Slice shader: ' + gl.getShaderInfoLog(s));
        }
        return s;
    }
}
