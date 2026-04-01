// Vis5D Web - Copyright (C) 2026 Bill Heyman (bill@heyman.ai)
// Licensed under the GNU General Public License v2+
// Based on Vis5D by Bill Hibbard et al.
// Topography renderer — renders a simple terrain surface at the bottom of the volume
// Generates a procedural terrain or flat ground plane with grid texture

export class TopoRenderer {
    constructor(gl) {
        this.gl = gl;
        this.program = this._createProgram();
        this.vao = null;
        this.indexCount = 0;
        this.visible = false;
        this.buf = null;
        this.tcBuf = null;
        this.idxBuf = null;
        this.texture = null;
    }

    /**
     * Create a ground plane at the bottom of the bounding box.
     * @param {Array} boxMin - [xMin, yMin, zMin]
     * @param {Array} boxMax - [xMax, yMax, zMax]
     * @param {number} nr - grid rows for terrain detail
     * @param {number} nc - grid columns
     */
    createGroundPlane(boxMin, boxMax, nr = 2, nc = 2) {
        const gl = this.gl;

        this.cleanup();

        const z = boxMin[2]; // bottom
        const positions = [];
        const texCoords = [];

        for (let r = 0; r < nr; r++) {
            for (let c = 0; c < nc; c++) {
                const x = boxMin[0] + (boxMax[0] - boxMin[0]) * c / (nc - 1);
                const y = boxMin[1] + (boxMax[1] - boxMin[1]) * r / (nr - 1);
                positions.push(x, y, z);
                texCoords.push(c / (nc - 1), r / (nr - 1));
            }
        }

        const indices = [];
        for (let r = 0; r < nr - 1; r++) {
            for (let c = 0; c < nc - 1; c++) {
                const tl = r * nc + c;
                indices.push(tl, tl + nc, tl + 1);
                indices.push(tl + 1, tl + nc, tl + nc + 1);
            }
        }

        this.vao = gl.createVertexArray();
        gl.bindVertexArray(this.vao);

        this.buf = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, this.buf);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(positions), gl.STATIC_DRAW);
        const posLoc = gl.getAttribLocation(this.program, 'aPosition');
        gl.enableVertexAttribArray(posLoc);
        gl.vertexAttribPointer(posLoc, 3, gl.FLOAT, false, 0, 0);

        this.tcBuf = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, this.tcBuf);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(texCoords), gl.STATIC_DRAW);
        const tcLoc = gl.getAttribLocation(this.program, 'aTexCoord');
        gl.enableVertexAttribArray(tcLoc);
        gl.vertexAttribPointer(tcLoc, 2, gl.FLOAT, false, 0, 0);

        this.idxBuf = gl.createBuffer();
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.idxBuf);
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(indices), gl.STATIC_DRAW);

        this.indexCount = indices.length;
        gl.bindVertexArray(null);

        // Create a checkerboard texture
        this._createCheckerTexture();
    }

    _createCheckerTexture() {
        const gl = this.gl;
        const size = 64;
        const data = new Uint8Array(size * size * 4);
        const checkSize = 8;

        for (let r = 0; r < size; r++) {
            for (let c = 0; c < size; c++) {
                const check = ((Math.floor(r / checkSize) + Math.floor(c / checkSize)) % 2 === 0);
                const idx = (r * size + c) * 4;
                const val = check ? 40 : 30;
                data[idx] = val;
                data[idx + 1] = val + 5;
                data[idx + 2] = val;
                data[idx + 3] = 200;
            }
        }

        if (this.texture) gl.deleteTexture(this.texture);
        this.texture = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, this.texture);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, size, size, 0, gl.RGBA, gl.UNSIGNED_BYTE, data);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
        gl.generateMipmap(gl.TEXTURE_2D);
    }

    cleanup() {
        const gl = this.gl;
        if (this.vao) gl.deleteVertexArray(this.vao);
        if (this.buf) gl.deleteBuffer(this.buf);
        if (this.tcBuf) gl.deleteBuffer(this.tcBuf);
        if (this.idxBuf) gl.deleteBuffer(this.idxBuf);
        if (this.texture) gl.deleteTexture(this.texture);
        this.vao = null;
        this.indexCount = 0;
    }

    draw(mvpMatrix) {
        if (!this.visible || !this.vao) return;
        const gl = this.gl;

        gl.useProgram(this.program);
        gl.uniformMatrix4fv(gl.getUniformLocation(this.program, 'uMVP'), false, mvpMatrix);

        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, this.texture);
        gl.uniform1i(gl.getUniformLocation(this.program, 'uTexture'), 0);

        gl.bindVertexArray(this.vao);
        gl.drawElements(gl.TRIANGLES, this.indexCount, gl.UNSIGNED_INT, 0);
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
    vTexCoord = aTexCoord * 4.0; // tile the texture
    gl_Position = uMVP * vec4(aPosition, 1.0);
}`;
        const fragSrc = `#version 300 es
precision highp float;
in vec2 vTexCoord;
uniform sampler2D uTexture;
out vec4 fragColor;
void main() {
    fragColor = texture(uTexture, vTexCoord);
}`;
        const vs = this._compile(gl.VERTEX_SHADER, vertSrc);
        const fs = this._compile(gl.FRAGMENT_SHADER, fragSrc);
        const prog = gl.createProgram();
        gl.attachShader(prog, vs);
        gl.attachShader(prog, fs);
        gl.linkProgram(prog);
        if (!gl.getProgramParameter(prog, gl.LINK_STATUS))
            throw new Error('Topo shader: ' + gl.getProgramInfoLog(prog));
        return prog;
    }

    _compile(type, src) {
        const gl = this.gl;
        const s = gl.createShader(type);
        gl.shaderSource(s, src);
        gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS))
            throw new Error('Topo shader: ' + gl.getShaderInfoLog(s));
        return s;
    }
}
