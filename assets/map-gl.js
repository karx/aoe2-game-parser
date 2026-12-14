/* Hawkeye map ground. WebGL2 draws the terrain, the elevation lip, fog and heat.
   Marks stay on the 2D canvas in map.html, which is also the path when WebGL2 is missing.
   WebGPU is not used: this page opens from disk, and a 120-tile map needs one draw, not a compute pass.

   The vertex transform is the same affine as map.html P(). Tile (0,0) is the left corner.
   An elevation step is a solid quad on the two screen-front edges. The tile footprint does not move.
   The lip is STEP of one tile's screen height per stored level, capped at STEP_CAP.
   The face colour is the tile colour multiplied by FACE. No new hue, no gradient. */
(function (root) {
  const FACE = 0.55;
  const STEP = 0.62;
  const STEP_CAP = 0.85;
  const PAD = 0.04;
  const ISO_HALF = 0.07;
  const STRIDE = 6;

  function parseHex(c) {
    const n = parseInt(String(c).replace('#', ''), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  function project(A, x, y) {
    return [A.a * x + A.c * y + A.e, A.b * x + A.d * y + A.f];
  }

  /* Screen-front edges of a unit tile under the isometric matrix
     (x up-right, y down-right): the +y edge and the -x edge. */
  function frontEdges(x, y) {
    return [
      { x0: x, y0: y + 1, x1: x + 1, y1: y + 1, nx: x, ny: y + 1 },
      { x0: x, y0: y, x1: x, y1: y + 1, nx: x - 1, ny: y },
    ];
  }

  function dropUnits(delta) {
    if (delta <= 0) return 0;
    return Math.min(STEP * delta, STEP_CAP);
  }

  function heatAlpha(v, max) {
    if (!v || !max) return 0;
    return Math.min(0.85, 0.12 + 0.75 * Math.sqrt(v / max));
  }

  function pushVert(dst, p, x, y, r, g, b, drop) {
    dst[p++] = x; dst[p++] = y; dst[p++] = r; dst[p++] = g; dst[p++] = b; dst[p++] = drop;
    return p;
  }

  function buildTerrain(dim, terrain, elev, rgbOf) {
    const n = dim * dim;
    const diamonds = new Float32Array(n * 6 * STRIDE);
    const faceList = [];
    const isoList = [];
    const wood = (x, y) => x >= 0 && y >= 0 && x < dim && y < dim && terrain[y * dim + x] === 1;
    const green = parseHex('#00ff88').map(c => c / 255);
    let dp = 0;
    for (let y = 0; y < dim; y++) {
      for (let x = 0; x < dim; x++) {
        const i = y * dim + x;
        const e = elev[i] || 0;
        const [r, g, b] = rgbOf(terrain[i], e);
        const x0 = x - PAD, y0 = y - PAD, x1 = x + 1 + PAD, y1 = y + 1 + PAD;
        const corners = [[x0, y0], [x1, y0], [x1, y1], [x0, y0], [x1, y1], [x0, y1]];
        for (let k = 0; k < corners.length; k++) dp = pushVert(diamonds, dp, corners[k][0], corners[k][1], r, g, b, 0);
        frontEdges(x, y).forEach(edge => {
          if (edge.nx < 0 || edge.ny < 0 || edge.nx >= dim || edge.ny >= dim) return;
          const delta = e - (elev[edge.ny * dim + edge.nx] || 0);
          const drop = dropUnits(delta);
          if (!drop) return;
          const fr = r * FACE, fg = g * FACE, fb = b * FACE;
          const top = [[edge.x0, edge.y0, 0], [edge.x1, edge.y1, 0], [edge.x1, edge.y1, drop], [edge.x0, edge.y0, 0], [edge.x1, edge.y1, drop], [edge.x0, edge.y0, drop]];
          top.forEach(v => faceList.push(v[0], v[1], fr, fg, fb, v[2]));
        });
        if (terrain[i] === 1 && !wood(x - 1, y) && !wood(x + 1, y) && !wood(x, y - 1) && !wood(x, y + 1)) {
          const yA = y + 0.5 - ISO_HALF, yB = y + 0.5 + ISO_HALF, xA = x + 0.18, xB = x + 0.82;
          [[xA, yA], [xB, yA], [xB, yB], [xA, yA], [xB, yB], [xA, yB]].forEach(v => {
            isoList.push(v[0], v[1], green[0], green[1], green[2], 0);
          });
        }
      }
    }
    return {
      diamonds, faces: new Float32Array(faceList), isolates: new Float32Array(isoList),
      verts: { diamonds: n * 6, faces: faceList.length / STRIDE, isolates: isoList.length / STRIDE },
    };
  }

  /* Straight-alpha source-over into a premultiplied RGBA buffer. One texel per tile. */
  function composite(dim, layers) {
    const acc = new Float32Array(dim * dim * 4);
    layers.forEach(layer => {
      const grid = layer.grid, rgb = layer.rgb, max = layer.max;
      if (!grid || !max) return;
      const r = rgb[0], g = rgb[1], b = rgb[2];
      for (let i = 0; i < grid.length; i++) {
        const a = heatAlpha(grid[i], max);
        if (!a) continue;
        const ia = 1 - a, o = i * 4;
        acc[o] = r * a + acc[o] * ia;
        acc[o + 1] = g * a + acc[o + 1] * ia;
        acc[o + 2] = b * a + acc[o + 2] * ia;
        acc[o + 3] = 255 * a + acc[o + 3] * ia;
      }
    });
    const out = new Uint8Array(acc.length);
    for (let i = 0; i < acc.length; i++) out[i] = Math.max(0, Math.min(255, Math.round(acc[i])));
    return out;
  }

  const VERT = `#version 300 es
layout(location=0) in vec2 a_xy;
layout(location=1) in vec3 a_rgb;
layout(location=2) in float a_drop;
uniform vec2 u_x;
uniform vec2 u_y;
uniform vec2 u_o;
uniform float u_step;
uniform vec2 u_res;
uniform float u_dpr;
out vec3 v_rgb;
void main() {
  vec2 css = vec2(u_x.x * a_xy.x + u_y.x * a_xy.y + u_o.x, u_x.y * a_xy.x + u_y.y * a_xy.y + u_o.y);
  css.y += a_drop * u_step;
  vec2 clip = (css * u_dpr) / u_res * 2.0 - 1.0;
  clip.y = -clip.y;
  gl_Position = vec4(clip, 0.0, 1.0);
  v_rgb = a_rgb;
}`;

  const FRAG = `#version 300 es
precision mediump float;
in vec3 v_rgb;
out vec4 o;
void main() { o = vec4(v_rgb, 1.0); }`;

  const TVERT = `#version 300 es
layout(location=0) in vec2 a_xy;
layout(location=1) in vec2 a_uv;
uniform vec2 u_x;
uniform vec2 u_y;
uniform vec2 u_o;
uniform vec2 u_res;
uniform float u_dpr;
out vec2 v_uv;
void main() {
  vec2 css = vec2(u_x.x * a_xy.x + u_y.x * a_xy.y + u_o.x, u_x.y * a_xy.x + u_y.y * a_xy.y + u_o.y);
  vec2 clip = (css * u_dpr) / u_res * 2.0 - 1.0;
  clip.y = -clip.y;
  gl_Position = vec4(clip, 0.0, 1.0);
  v_uv = a_uv;
}`;

  const TFRAG = `#version 300 es
precision mediump float;
in vec2 v_uv;
uniform sampler2D u_tex;
out vec4 o;
void main() { o = texture(u_tex, v_uv); }`;

  function compile(gl, type, src) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      const log = gl.getShaderInfoLog(sh);
      gl.deleteShader(sh);
      throw new Error(log || 'shader');
    }
    return sh;
  }

  function program(gl, vs, fs) {
    const p = gl.createProgram();
    gl.attachShader(p, compile(gl, gl.VERTEX_SHADER, vs));
    gl.attachShader(p, compile(gl, gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || 'link');
    return p;
  }

  function mesh(gl, data) {
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    return { buf, n: data.length / STRIDE };
  }

  function bindColored(gl, m) {
    gl.bindBuffer(gl.ARRAY_BUFFER, m.buf);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, STRIDE * 4, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, STRIDE * 4, 8);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 1, gl.FLOAT, false, STRIDE * 4, 20);
  }

  function texQuad(gl, dim) {
    const d = dim;
    const data = new Float32Array([
      0, 0, 0, 0, d, 0, 1, 0, d, d, 1, 1,
      0, 0, 0, 0, d, d, 1, 1, 0, d, 0, 1,
    ]);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    return { buf, n: 6 };
  }

  function makeTex(gl) {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  }

  function create(canvas) {
    const gl = canvas.getContext('webgl2', {
      alpha: true, antialias: false, premultipliedAlpha: true, depth: false, stencil: false,
      preserveDrawingBuffer: true,
    });
    if (!gl) return null;
    let colorProg, texProg, ground, fogTex, heatTex, quad, view, dim = 0;
    try {
      colorProg = program(gl, VERT, FRAG);
      texProg = program(gl, TVERT, TFRAG);
      fogTex = makeTex(gl);
      heatTex = makeTex(gl);
    } catch (err) {
      console.error(err);
      return null;
    }
    const api = {
      lost: false,
      setTerrain(built, mapDim) {
        ground = {
          diamonds: mesh(gl, built.diamonds),
          faces: mesh(gl, built.faces),
          isolates: mesh(gl, built.isolates),
        };
        dim = mapDim;
        quad = texQuad(gl, mapDim);
      },
      setView(A, dpr, cssW, cssH) {
        view = { A, dpr, cssW, cssH };
      },
      setFog(alpha) {
        const rgba = new Uint8Array(dim * dim * 4);
        for (let i = 0; i < alpha.length; i++) rgba[i * 4 + 3] = alpha[i];
        gl.bindTexture(gl.TEXTURE_2D, fogTex);
        gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, dim, dim, 0, gl.RGBA, gl.UNSIGNED_BYTE, rgba);
      },
      setHeat(rgba) {
        gl.bindTexture(gl.TEXTURE_2D, heatTex);
        gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, dim, dim, 0, gl.RGBA, gl.UNSIGNED_BYTE, rgba);
      },
      draw(opts) {
        if (!view || !ground) return;
        const { A, dpr, cssW, cssH } = view;
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.disable(gl.BLEND);
        gl.useProgram(colorProg);
        gl.uniform2f(gl.getUniformLocation(colorProg, 'u_x'), A.a, A.b);
        gl.uniform2f(gl.getUniformLocation(colorProg, 'u_y'), A.c, A.d);
        gl.uniform2f(gl.getUniformLocation(colorProg, 'u_o'), A.e, A.f);
        gl.uniform1f(gl.getUniformLocation(colorProg, 'u_step'), A.s);
        gl.uniform2f(gl.getUniformLocation(colorProg, 'u_res'), canvas.width, canvas.height);
        gl.uniform1f(gl.getUniformLocation(colorProg, 'u_dpr'), dpr);
        bindColored(gl, ground.diamonds);
        gl.drawArrays(gl.TRIANGLES, 0, ground.diamonds.n);
        if (opts.faces && ground.faces.n) {
          bindColored(gl, ground.faces);
          gl.drawArrays(gl.TRIANGLES, 0, ground.faces.n);
        }
        if (ground.isolates.n) {
          bindColored(gl, ground.isolates);
          gl.drawArrays(gl.TRIANGLES, 0, ground.isolates.n);
        }
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        const drawTex = tex => {
          gl.useProgram(texProg);
          gl.uniform2f(gl.getUniformLocation(texProg, 'u_x'), A.a, A.b);
          gl.uniform2f(gl.getUniformLocation(texProg, 'u_y'), A.c, A.d);
          gl.uniform2f(gl.getUniformLocation(texProg, 'u_o'), A.e, A.f);
          gl.uniform2f(gl.getUniformLocation(texProg, 'u_res'), canvas.width, canvas.height);
          gl.uniform1f(gl.getUniformLocation(texProg, 'u_dpr'), dpr);
          gl.bindBuffer(gl.ARRAY_BUFFER, quad.buf);
          gl.enableVertexAttribArray(0);
          gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 16, 0);
          gl.enableVertexAttribArray(1);
          gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 16, 8);
          gl.disableVertexAttribArray(2);
          gl.activeTexture(gl.TEXTURE0);
          gl.bindTexture(gl.TEXTURE_2D, tex);
          gl.uniform1i(gl.getUniformLocation(texProg, 'u_tex'), 0);
          gl.drawArrays(gl.TRIANGLES, 0, quad.n);
        };
        if (opts.fog) drawTex(fogTex);
        if (opts.heat) drawTex(heatTex);
        api._css = { cssW, cssH, dpr };
      },
      drop() {
        [ground && ground.diamonds, ground && ground.faces, ground && ground.isolates, quad].forEach(m => {
          if (m) gl.deleteBuffer(m.buf);
        });
        gl.deleteTexture(fogTex);
        gl.deleteTexture(heatTex);
        gl.deleteProgram(colorProg);
        gl.deleteProgram(texProg);
      },
      readCss(x, y) {
        const dpr = view ? view.dpr : 1;
        const cssH = view ? view.cssH : canvas.height / dpr;
        const px = Math.max(0, Math.min(canvas.width - 1, Math.floor(x * dpr)));
        const py = Math.max(0, Math.min(canvas.height - 1, canvas.height - 1 - Math.floor(y * dpr)));
        const p = new Uint8Array(4);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.readPixels(px, py, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, p);
        return [p[0], p[1], p[2], p[3]];
      },
    };
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); api.lost = true; });
    canvas.hkReadCss = (x, y) => api.readCss(x, y);
    return api;
  }

  root.HKMapGL = {
    FACE, STEP, STEP_CAP, PAD, create, buildTerrain, project, frontEdges, dropUnits, heatAlpha, composite, parseHex,
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
