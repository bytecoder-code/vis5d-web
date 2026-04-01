// Vis5D Web - Copyright (C) 2026 Bill Heyman (bill@heyman.ai)
// Licensed under the GNU General Public License v2+
// Based on Vis5D by Bill Hibbard et al.
// Line renderer — draws GL_LINES with constant color

export class LineRenderer {
    constructor(gl, program) {
        this.gl = gl;
        this.program = program;
        this.objects = []; // { vao, vertexCount, color }
    }

    upload(positions, color = [1, 1, 1, 1]) {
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

        const obj = { vao, vertexCount: positions.length / 3, color, buf };
        this.objects.push(obj);
        return obj;
    }

    clear() {
        const gl = this.gl;
        for (const o of this.objects) {
            gl.deleteVertexArray(o.vao);
            gl.deleteBuffer(o.buf);
        }
        this.objects = [];
    }

    draw(mvpMatrix) {
        const gl = this.gl;
        gl.useProgram(this.program);
        gl.uniformMatrix4fv(gl.getUniformLocation(this.program, 'uMVP'), false, mvpMatrix);

        for (const obj of this.objects) {
            gl.uniform4fv(gl.getUniformLocation(this.program, 'uColor'), obj.color);
            gl.bindVertexArray(obj.vao);
            gl.drawArrays(gl.LINES, 0, obj.vertexCount);
        }
        gl.bindVertexArray(null);
    }
}
