// Vis5D Web - Copyright (C) 2026 Bill Heyman (bill@heyman.ai)
// Licensed under the GNU General Public License v2+
// Based on Vis5D by Bill Hibbard et al.
// Line renderer — draws GL_LINES with constant color
// Includes wide-line support via instanced screen-space quads (inspired by Vis5dPlus)

export class LineRenderer {
    constructor(gl, program) {
        this.gl = gl;
        this.program = program;
        this.objects = []; // { vao, vertexCount, color, lineWidth }
        this._wideProgram = null;
        this._quadBuf = null;
    }

    upload(positions, color = [1, 1, 1, 1], lineWidth = 1) {
        const gl = this.gl;

        const vao = gl.createVertexArray();
        gl.bindVertexArray(vao);

        const buf = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, buf);
        gl.bufferData(gl.ARRAY_BUFFER, positions, gl.STATIC_DRAW);
        const loc = gl.getAttribLocation(this.program, 'aPosition');
        gl.enableVertexAttribArray(loc);
        gl.vertexAttribPointer(loc, 3, gl.FLOAT, false, 0, 0);

        gl.bindVertexArray(null);

        const obj = { vao, vertexCount: positions.length / 3, color, buf, lineWidth };
        this.objects.push(obj);

        // If wide lines requested, also prepare instanced geometry
        if (lineWidth > 1) {
            this._prepareWideLine(obj, positions);
        }

        return obj;
    }

    _prepareWideLine(obj, positions) {
        const gl = this.gl;
        if (!this._wideProgram) this._initWideLineProgram();

        // Each line segment (2 vertices) becomes an instance
        // The quad vertices expand the line in screen space
        const numSegments = positions.length / 6; // 2 verts * 3 components per segment

        const wideVao = gl.createVertexArray();
        gl.bindVertexArray(wideVao);

        // Quad template: 6 vertices (2 triangles) for a [-1,1] x [-0.5,0.5] strip
        if (!this._quadBuf) {
            const quad = new Float32Array([
                0, -0.5,  1, -0.5,  0, 0.5,
                0,  0.5,  1, -0.5,  1, 0.5,
            ]);
            this._quadBuf = gl.createBuffer();
            gl.bindBuffer(gl.ARRAY_BUFFER, this._quadBuf);
            gl.bufferData(gl.ARRAY_BUFFER, quad, gl.STATIC_DRAW);
        }

        // Bind quad positions (per-vertex)
        gl.bindBuffer(gl.ARRAY_BUFFER, this._quadBuf);
        const qLoc = gl.getAttribLocation(this._wideProgram, 'aQuadPos');
        gl.enableVertexAttribArray(qLoc);
        gl.vertexAttribPointer(qLoc, 2, gl.FLOAT, false, 0, 0);

        // Bind segment endpoints (per-instance)
        // aSegA = first 3 floats, aSegB = next 3 floats, stride = 24 bytes per segment
        const segBuf = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, segBuf);
        gl.bufferData(gl.ARRAY_BUFFER, positions, gl.STATIC_DRAW);

        const aLoc = gl.getAttribLocation(this._wideProgram, 'aSegA');
        gl.enableVertexAttribArray(aLoc);
        gl.vertexAttribPointer(aLoc, 3, gl.FLOAT, false, 24, 0);
        gl.vertexAttribDivisor(aLoc, 1);

        const bLoc = gl.getAttribLocation(this._wideProgram, 'aSegB');
        gl.enableVertexAttribArray(bLoc);
        gl.vertexAttribPointer(bLoc, 3, gl.FLOAT, false, 24, 12);
        gl.vertexAttribDivisor(bLoc, 1);

        gl.bindVertexArray(null);

        obj.wideVao = wideVao;
        obj.wideSegBuf = segBuf;
        obj.numSegments = numSegments;
    }

    clear() {
        const gl = this.gl;
        for (const o of this.objects) {
            gl.deleteVertexArray(o.vao);
            gl.deleteBuffer(o.buf);
            if (o.wideVao) gl.deleteVertexArray(o.wideVao);
            if (o.wideSegBuf) gl.deleteBuffer(o.wideSegBuf);
        }
        this.objects = [];
    }

    draw(mvpMatrix) {
        const gl = this.gl;
        const viewport = gl.getParameter(gl.VIEWPORT);

        // Draw thin lines normally
        gl.useProgram(this.program);
        gl.uniformMatrix4fv(gl.getUniformLocation(this.program, 'uMVP'), false, mvpMatrix);

        for (const obj of this.objects) {
            if (obj.lineWidth > 1 && obj.wideVao) continue; // drawn separately
            gl.uniform4fv(gl.getUniformLocation(this.program, 'uColor'), obj.color);
            gl.bindVertexArray(obj.vao);
            gl.drawArrays(gl.LINES, 0, obj.vertexCount);
        }

        // Draw wide lines with instanced quads
        const hasWide = this.objects.some(o => o.lineWidth > 1 && o.wideVao);
        if (hasWide && this._wideProgram) {
            gl.useProgram(this._wideProgram);
            gl.uniformMatrix4fv(gl.getUniformLocation(this._wideProgram, 'uMVP'), false, mvpMatrix);
            gl.uniform2f(gl.getUniformLocation(this._wideProgram, 'uViewport'), viewport[2], viewport[3]);

            for (const obj of this.objects) {
                if (!obj.wideVao || obj.lineWidth <= 1) continue;
                gl.uniform4fv(gl.getUniformLocation(this._wideProgram, 'uColor'), obj.color);
                gl.uniform1f(gl.getUniformLocation(this._wideProgram, 'uWidth'), obj.lineWidth);
                gl.bindVertexArray(obj.wideVao);
                gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, obj.numSegments);
            }
        }

        gl.bindVertexArray(null);
    }

    _initWideLineProgram() {
        const gl = this.gl;

        const vertSrc = `#version 300 es
precision highp float;

in vec2 aQuadPos;   // per-vertex quad position: x in [0,1], y in [-0.5,0.5]
in vec3 aSegA;      // per-instance segment start (world)
in vec3 aSegB;      // per-instance segment end (world)

uniform mat4 uMVP;
uniform vec2 uViewport;
uniform float uWidth;

void main() {
    // Project both endpoints to clip space
    vec4 clipA = uMVP * vec4(aSegA, 1.0);
    vec4 clipB = uMVP * vec4(aSegB, 1.0);

    // NDC
    vec2 ndcA = clipA.xy / clipA.w;
    vec2 ndcB = clipB.xy / clipB.w;

    // Screen-space direction and perpendicular
    vec2 dir = normalize((ndcB - ndcA) * uViewport);
    vec2 perp = vec2(-dir.y, dir.x) / uViewport * uWidth;

    // Interpolate along the segment
    vec4 clip = mix(clipA, clipB, aQuadPos.x);
    vec2 offset = perp * aQuadPos.y;
    clip.xy += offset * clip.w;

    gl_Position = clip;
}`;

        const fragSrc = `#version 300 es
precision highp float;
uniform vec4 uColor;
out vec4 fragColor;
void main() {
    fragColor = uColor;
}`;

        const vs = this._compile(gl.VERTEX_SHADER, vertSrc);
        const fs = this._compile(gl.FRAGMENT_SHADER, fragSrc);
        this._wideProgram = gl.createProgram();
        gl.attachShader(this._wideProgram, vs);
        gl.attachShader(this._wideProgram, fs);
        gl.linkProgram(this._wideProgram);
        if (!gl.getProgramParameter(this._wideProgram, gl.LINK_STATUS)) {
            console.error('Wide line shader link:', gl.getProgramInfoLog(this._wideProgram));
            this._wideProgram = null;
        }
    }

    _compile(type, src) {
        const gl = this.gl;
        const s = gl.createShader(type);
        gl.shaderSource(s, src);
        gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
            console.error('Wide line shader:', gl.getShaderInfoLog(s));
        }
        return s;
    }
}
