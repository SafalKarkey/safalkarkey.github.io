/* The little of WebGL2 this page needs, without a library. */

export function createGL(canvas) {
    const gl = canvas.getContext("webgl2", { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: "high-performance" });
    if (!gl || !gl.getExtension("EXT_color_buffer_float")) return null;
    gl.getExtension("OES_texture_float_linear");
    gl.getExtension("EXT_float_blend");
    return gl;
}

export function program(gl, name, vs, fs, defines = "") {
    const make = (type, src) => {
        const s = gl.createShader(type);
        gl.shaderSource(s, `#version 300 es\nprecision highp float;precision highp int;precision highp sampler2D;precision highp sampler3D;precision highp sampler2DArray;precision highp sampler2DShadow;\n${defines}\n${src}`);
        gl.compileShader(s);
        return s;
    };
    const p = gl.createProgram();
    const v = make(gl.VERTEX_SHADER, vs);
    const f = make(gl.FRAGMENT_SHADER, fs);
    gl.attachShader(p, v);
    gl.attachShader(p, f);
    gl.linkProgram(p);
    const prog = { p, name, u: null, units: 0 };
    // Compiling can take seconds on some systems. Ask whether it is done without waiting for it.
    const parallel = gl.getExtension("KHR_parallel_shader_compile");
    prog.done = () => prog.u || !parallel || gl.getProgramParameter(p, parallel.COMPLETION_STATUS_KHR);
    prog.ready = () => {
        if (prog.u) return prog;
        if (!gl.getProgramParameter(p, gl.LINK_STATUS))
            throw new Error(`${name}: ${gl.getShaderInfoLog(v) || ""}${gl.getShaderInfoLog(f) || ""}${gl.getProgramInfoLog(p) || ""}`);
        prog.u = {};
        const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
        gl.useProgram(p);
        for (let i = 0; i < n; i++) {
            const { name: raw, type, size } = gl.getActiveUniform(p, i);
            const key = raw.replace("[0]", "");
            const at = gl.getUniformLocation(p, raw);
            const sampler = type === gl.SAMPLER_2D || type === gl.SAMPLER_3D || type === gl.SAMPLER_2D_SHADOW || type === gl.SAMPLER_2D_ARRAY;
            prog.u[key] = { at, type, size, unit: sampler ? prog.units++ : -1 };
            if (sampler) gl.uniform1i(at, prog.u[key].unit);
        }
        return prog;
    };
    return prog;
}

// Sets whichever of the given values the program actually uses.
export function setup(gl, prog, ...groups) {
    prog.ready();
    gl.useProgram(prog.p);
    for (const values of groups) for (const key in values) set(gl, prog, key, values[key]);
}

export function set(gl, prog, key, v) {
    const u = prog.u[key];
    if (!u || v === undefined || v === null) return;
    if (u.unit >= 0) {
        gl.activeTexture(gl.TEXTURE0 + u.unit);
        gl.bindTexture(v.target, v.t);
        return;
    }
    switch (u.type) {
        case gl.FLOAT: if (u.size > 1) gl.uniform1fv(u.at, v); else gl.uniform1f(u.at, v); break;
        case gl.FLOAT_VEC2: gl.uniform2fv(u.at, v); break;
        case gl.FLOAT_VEC3: gl.uniform3fv(u.at, v); break;
        case gl.FLOAT_VEC4: gl.uniform4fv(u.at, v); break;
        case gl.FLOAT_MAT4: gl.uniformMatrix4fv(u.at, false, v); break;
        default: gl.uniform1i(u.at, v);
    }
}

const FORMATS = {
    r8: ["R8", "RED", "UNSIGNED_BYTE"], rg8: ["RG8", "RG", "UNSIGNED_BYTE"], rgba8: ["RGBA8", "RGBA", "UNSIGNED_BYTE"], srgb: ["SRGB8_ALPHA8", "RGBA", "UNSIGNED_BYTE"],
    r32f: ["R32F", "RED", "FLOAT"], r16f: ["R16F", "RED", "HALF_FLOAT"], rgba16f: ["RGBA16F", "RGBA", "HALF_FLOAT"], rgba32f: ["RGBA32F", "RGBA", "FLOAT"],
    depth: ["DEPTH_COMPONENT24", "DEPTH_COMPONENT", "UNSIGNED_INT"],
};

export function texture(gl, w, h, format, { data = null, source = null, linear = true, mips = false, repeat = false, compare = false, d = 0 } = {}) {
    const target = d ? gl.TEXTURE_3D : gl.TEXTURE_2D;
    const [internal, fmt, type] = FORMATS[format].map((k) => gl[k]);
    const t = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(target, t);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    if (d) gl.texImage3D(target, 0, internal, w, h, d, 0, fmt, type, data);
    else if (source) gl.texImage2D(target, 0, internal, fmt, type, source);
    else gl.texImage2D(target, 0, internal, w, h, 0, fmt, type, data);
    if (mips) {
        gl.generateMipmap(target);
        const aniso = gl.getExtension("EXT_texture_filter_anisotropic");
        if (aniso) gl.texParameteri(target, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 8);
    }
    gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : linear ? gl.LINEAR : gl.NEAREST);
    gl.texParameteri(target, gl.TEXTURE_MAG_FILTER, linear ? gl.LINEAR : gl.NEAREST);
    const wrap = repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE;
    for (const axis of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, ...(d ? [gl.TEXTURE_WRAP_R] : [])]) gl.texParameteri(target, axis, wrap);
    if (compare) {
        gl.texParameteri(target, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
        gl.texParameteri(target, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
    }
    return { t, w, h, target };
}

// Several pictures of one size in one texture, so that they take up one of the 16 places a shader has
export function layered(gl, w, h, layers, format, { mips = false, levels = 1, repeat = false } = {}) {
    const t = gl.createTexture(), kind = gl.TEXTURE_2D_ARRAY, wrap = repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(kind, t);
    gl.texStorage3D(kind, mips ? Math.floor(Math.log2(Math.max(w, h))) + 1 : levels, gl[FORMATS[format][0]], w, h, layers);
    gl.texParameteri(kind, gl.TEXTURE_MIN_FILTER, mips || levels > 1 ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    gl.texParameteri(kind, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(kind, gl.TEXTURE_WRAP_S, wrap);
    gl.texParameteri(kind, gl.TEXTURE_WRAP_T, wrap);
    const aniso = (mips || levels > 1) && gl.getExtension("EXT_texture_filter_anisotropic");
    if (aniso) gl.texParameteri(kind, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 4);
    return { t, w, h, target: kind };
}
export function layerTarget(gl, tex, layer) {
    const f = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, tex.t, 0, layer);
    return { f, w: tex.w, h: tex.h, tex };
}
export function mipmaps(gl, tex) {
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(tex.target, tex.t);
    gl.generateMipmap(tex.target);
}

export function target(gl, w, h, color, depth = null) {
    const f = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    const list = Array.isArray(color) ? color : color ? [color] : [];
    list.forEach((c, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, c.t, 0));
    if (list.length > 1) gl.drawBuffers(list.map((_, i) => gl.COLOR_ATTACHMENT0 + i));
    if (!list.length) gl.drawBuffers([gl.NONE]);
    if (depth) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth.t, 0);
    return { f, w, h, tex: list[0] || depth, depth };
}

export function multisampled(gl, w, h, samples) {
    const f = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    const bufs = [[gl.RGBA16F, gl.COLOR_ATTACHMENT0], [gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT]].map(([format, at]) => {
        const r = gl.createRenderbuffer();
        gl.bindRenderbuffer(gl.RENDERBUFFER, r);
        gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, format, w, h);
        gl.framebufferRenderbuffer(gl.FRAMEBUFFER, at, gl.RENDERBUFFER, r);
        return r;
    });
    const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    return { f, w, h, bufs, ok };
}

export function bind(gl, t) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, t ? t.f : null);
    if (t) gl.viewport(0, 0, t.w, t.h);
}

export function buffer(gl, data, kind = gl.ARRAY_BUFFER, usage = gl.STATIC_DRAW) {
    const b = gl.createBuffer();
    gl.bindBuffer(kind, b);
    gl.bufferData(kind, data, usage);
    return b;
}

// attributes: [location, size, type, normalized, stride, offset, divisor, integer]
export function vao(gl, buffers, index = null) {
    const v = gl.createVertexArray();
    gl.bindVertexArray(v);
    for (const [b, attributes] of buffers) {
        gl.bindBuffer(gl.ARRAY_BUFFER, b);
        for (const [loc, size, type, norm, stride, offset, div = 0, int = false] of attributes) {
            gl.enableVertexAttribArray(loc);
            if (int) gl.vertexAttribIPointer(loc, size, type, stride, offset);
            else gl.vertexAttribPointer(loc, size, type, norm, stride, offset);
            if (div) gl.vertexAttribDivisor(loc, div);
        }
    }
    if (index) gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, index);
    gl.bindVertexArray(null);
    return v;
}

export const QUAD = "out vec2 uv;void main(){uv=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(uv*2.-1.,1.,1.);}";

let empty = null;
export function quad(gl) {
    empty ??= gl.createVertexArray();
    gl.bindVertexArray(empty);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
}
