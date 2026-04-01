// Vis5D Web - Copyright (C) 2026 Bill Heyman (bill@heyman.ai)
// Licensed under the GNU General Public License v2+
// Based on Vis5D by Bill Hibbard et al.
// Mesh renderer — uploads and draws indexed triangle meshes with Phong shading

export class MeshRenderer {
    constructor(gl, program) {
        this.gl = gl;
        this.program = program;
        this.meshes = []; // { vao, indexCount, color, opacity }
    }

    upload(positions, normals, indices, color = [0.2, 0.6, 1.0], opacity = 1.0) {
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

        // Normal buffer
        const normBuf = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, normBuf);
        gl.bufferData(gl.ARRAY_BUFFER, normals, gl.STATIC_DRAW);
        const normLoc = gl.getAttribLocation(this.program, 'aNormal');
        gl.enableVertexAttribArray(normLoc);
        gl.vertexAttribPointer(normLoc, 3, gl.FLOAT, false, 0, 0);

        // Index buffer
        const idxBuf = gl.createBuffer();
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, idxBuf);
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);

        gl.bindVertexArray(null);

        const mesh = {
            vao, indexCount: indices.length, color, opacity,
            posBuf, normBuf, idxBuf,
        };
        this.meshes.push(mesh);
        return mesh;
    }

    clear() {
        const gl = this.gl;
        for (const m of this.meshes) {
            gl.deleteVertexArray(m.vao);
            gl.deleteBuffer(m.posBuf);
            gl.deleteBuffer(m.normBuf);
            gl.deleteBuffer(m.idxBuf);
        }
        this.meshes = [];
    }

    draw(mvpMatrix, normalMatrix, lightDir, ambient) {
        const gl = this.gl;
        gl.useProgram(this.program);
        gl.uniformMatrix4fv(gl.getUniformLocation(this.program, 'uMVP'), false, mvpMatrix);
        gl.uniformMatrix4fv(gl.getUniformLocation(this.program, 'uNormalMatrix'), false, normalMatrix);
        gl.uniform3fv(gl.getUniformLocation(this.program, 'uLightDir'), lightDir);
        gl.uniform3fv(gl.getUniformLocation(this.program, 'uAmbient'), ambient);

        for (const mesh of this.meshes) {
            if (mesh.hidden) continue;
            gl.uniform3fv(gl.getUniformLocation(this.program, 'uColor'), mesh.color);
            gl.uniform1f(gl.getUniformLocation(this.program, 'uOpacity'), mesh.opacity);
            gl.bindVertexArray(mesh.vao);
            gl.drawElements(gl.TRIANGLES, mesh.indexCount, gl.UNSIGNED_INT, 0);
        }
        gl.bindVertexArray(null);
    }
}
