/* The lens in the first screen. One WebGL quad: the headline is painted into a texture at the exact place the
   browser laid it out, and a round piece of glass bends it. If WebGL is missing, nothing changes: the headline
   stays ordinary text. People who asked for less motion get the glass standing still. */
(() => {
  "use strict";
  const canvas = document.getElementById("lens"), hero = document.getElementById("top"), title = document.getElementById("hero-title");
  if (!canvas || !hero || !title || !window.WebGLRenderingContext) return;
  let gl = null;
  try { gl = canvas.getContext("webgl", { alpha: false, antialias: false, powerPreference: "low-power" }); } catch (e) { gl = null; }
  if (!gl) return;

  const VERT = "attribute vec2 p; varying vec2 v; void main(){ v = p * .5 + .5; gl_Position = vec4(p, 0., 1.); }";
  const FRAG = `
precision highp float;
varying vec2 v;
uniform sampler2D uText;
uniform vec2 uRes, uLens;
uniform float uRad, uTime;
vec3 room(vec2 uv) {
  vec3 top = vec3(0.137, 0.188, 0.961), bottom = vec3(0.078, 0.102, 0.620), glow = vec3(0.239, 0.361, 1.0);
  vec3 c = mix(bottom, top, clamp(uv.y, 0.0, 1.0));
  vec2 g = (uv - vec2(0.84, 0.94)) * vec2(uRes.x / uRes.y, 1.0);
  return mix(c, glow, 0.9 * (1.0 - smoothstep(0.0, 0.8, length(g))));
}
float ink(vec2 uv) { return texture2D(uText, uv).a; }
void main() {
  vec2 px = v * uRes, d = px - uLens;
  float wobble = 1.0 + 0.016 * sin(atan(d.y, d.x) * 3.0 + uTime * 0.9) + 0.010 * sin(atan(d.y, d.x) * 5.0 - uTime * 0.6);
  float r = length(d) / (uRad * wobble);
  vec3 col = mix(room(v), vec3(1.0), ink(v));
  float shade = 1.0 - smoothstep(0.9, 1.5, length(d - vec2(0.10, -0.17) * uRad) / uRad);     // the shadow the glass throws on the wall
  col *= 1.0 - 0.2 * shade;
  if (r < 1.0) {
    vec2 n = d / uRad;
    float bend = mix(0.58, 1.0, pow(r, 2.6));                                                // the middle magnifies, the rim squeezes
    vec2 s = (uLens + d * bend) / uRes;
    vec2 k = n * (0.006 + 0.024 * r * r) * uRad / uRes;                                      // colours part towards the rim
    vec3 wall = room(s);
    vec3 g = vec3(mix(wall.r, 1.0, ink(s - k)), mix(wall.g, 1.0, ink(s)), mix(wall.b, 1.0, ink(s + k)));
    g = mix(g, vec3(0.78, 0.92, 1.0), 0.06 + 0.26 * smoothstep(0.80, 1.0, r));               // the glass itself
    g += vec3(1.0) * 0.20 * (1.0 - smoothstep(0.0, 0.44, length(n - vec2(-0.36, 0.44))));    // a window of light, upper left
    g += vec3(0.6, 0.8, 1.0) * 0.08 * (1.0 - smoothstep(0.0, 0.55, length(n - vec2(0.40, -0.50))));
    col = mix(col, g, 1.0 - smoothstep(1.0 - 2.5 / uRad, 1.0, r));
  }
  gl_FragColor = vec4(col, 1.0);
}`;

  function shader(type, src) {
    const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
    return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null;
  }
  const vs = shader(gl.VERTEX_SHADER, VERT), fs = shader(gl.FRAGMENT_SHADER, FRAG);
  if (!vs || !fs) return;
  const prog = gl.createProgram(); gl.attachShader(prog, vs); gl.attachShader(prog, fs); gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;
  gl.useProgram(prog);
  const quad = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, "p"); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const U = { res: gl.getUniformLocation(prog, "uRes"), lens: gl.getUniformLocation(prog, "uLens"), rad: gl.getUniformLocation(prog, "uRad"), time: gl.getUniformLocation(prog, "uTime") };
  const tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);

  const paper = document.createElement("canvas"), ctx = paper.getContext("2d");
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  let W = 1, H = 1, dpr = 1, rad = 160, box = null, seen = true, raf = 0, started = false, held = false;
  const at = { x: 0, y: 0 }, goal = { x: 0, y: 0 }, home = { x: 0, y: 0, ax: 0, ay: 0 };

  /* Paint each word where the browser put it. A word is scaled to the width the browser gave it, so the picture
     and the real text agree even where the canvas picks a slightly different width of the typeface. */
  function paint() {
    const frame = hero.getBoundingClientRect(), cs = getComputedStyle(title), size = parseFloat(cs.fontSize) * dpr;
    ctx.clearRect(0, 0, W, H);
    ctx.font = cs.fontWeight + " " + size + "px " + cs.fontFamily;
    try { ctx.fontStretch = "expanded"; } catch (e) { /* older browsers: the scaling below covers it */ }
    ctx.fillStyle = "#fff"; ctx.textBaseline = "alphabetic";
    const m = ctx.measureText("Hg"), up = m.fontBoundingBoxAscent || m.actualBoundingBoxAscent, down = m.fontBoundingBoxDescent || m.actualBoundingBoxDescent;
    const range = document.createRange(), walk = document.createTreeWalker(title, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walk.nextNode())) {
      const word = /\S+/g; let hit;
      while ((hit = word.exec(node.nodeValue))) {
        range.setStart(node, hit.index); range.setEnd(node, hit.index + hit[0].length);
        const b = range.getBoundingClientRect(); if (!b.width) continue;
        const natural = ctx.measureText(hit[0]).width || 1;
        ctx.save(); ctx.translate((b.left - frame.left) * dpr, (b.top - frame.top + b.height * up / (up + down)) * dpr); ctx.scale(b.width * dpr / natural, 1); ctx.fillText(hit[0], 0, 0); ctx.restore();
      }
    }
    gl.bindTexture(gl.TEXTURE_2D, tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, paper);
    const t = title.getBoundingClientRect();
    box = { left: t.left - frame.left, top: t.top - frame.top, width: t.width, height: t.height, heroW: frame.width, heroH: frame.height };
    home.x = box.left + box.width * 0.66; home.y = box.top + box.height * 0.42; home.ax = box.width * 0.27; home.ay = box.height * 0.17;      // left alone, the glass stays on the headline and off the text under it
  }

  function fit() {
    const frame = hero.getBoundingClientRect(); if (!frame.width || !frame.height) return;
    dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    W = Math.max(2, Math.round(frame.width * dpr)); H = Math.max(2, Math.round(frame.height * dpr));
    canvas.width = paper.width = W; canvas.height = paper.height = H; gl.viewport(0, 0, W, H);
    rad = Math.max(86, Math.min(frame.width * 0.155, parseFloat(getComputedStyle(title).fontSize) * 1.48, 236));
    paint();
    if (!started || still.matches) { at.x = goal.x = home.x; at.y = goal.y = home.y; }      // with less motion nothing glides, so after a resize or a turn of the phone the glass is put in its place at once
    draw(performance.now());
  }

  function draw(now) {
    gl.uniform2f(U.res, W, H); gl.uniform2f(U.lens, at.x * dpr, H - at.y * dpr); gl.uniform1f(U.rad, rad * dpr * (held ? 1.12 : 1)); gl.uniform1f(U.time, still.matches ? 0 : now / 1000);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    if (!started) { started = true; document.documentElement.classList.add("lens-on"); }
  }

  let follow = false;
  function tick(now) {
    raf = 0;
    if (!follow) { goal.x = home.x + home.ax * Math.sin(now * 0.00041); goal.y = home.y + home.ay * Math.sin(now * 0.00057 + 1.3); }
    at.x += (goal.x - at.x) * 0.075; at.y += (goal.y - at.y) * 0.075;
    draw(now);
    if (seen && !document.hidden && !still.matches) raf = requestAnimationFrame(tick);
  }
  function wake() { if (!raf && seen && !document.hidden && !still.matches) raf = requestAnimationFrame(tick); }

  hero.addEventListener("pointermove", (e) => {
    if (e.pointerType === "touch" && !held) return;
    const f = hero.getBoundingClientRect(); goal.x = e.clientX - f.left; goal.y = e.clientY - f.top; follow = true;
    if (still.matches) { at.x = goal.x; at.y = goal.y; draw(0); } else wake();
  }, { passive: true });
  hero.addEventListener("pointerleave", () => { follow = false; held = false; });
  hero.addEventListener("pointerdown", (e) => { held = true; const f = hero.getBoundingClientRect(); goal.x = e.clientX - f.left; goal.y = e.clientY - f.top; follow = true; wake(); }, { passive: true });
  addEventListener("pointerup", () => { held = false; if (matchMedia("(hover: none)").matches) follow = false; }, { passive: true });
  addEventListener("pointercancel", () => { held = false; follow = false; }, { passive: true });

  if ("IntersectionObserver" in window) new IntersectionObserver((list) => { seen = list[0].isIntersecting; wake(); }, { threshold: 0.02 }).observe(hero);
  document.addEventListener("visibilitychange", wake);
  let again = 0;
  const refit = () => { clearTimeout(again); again = setTimeout(fit, 120); };
  if ("ResizeObserver" in window) new ResizeObserver(refit).observe(hero); else addEventListener("resize", refit);
  canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); document.documentElement.classList.remove("lens-on"); cancelAnimationFrame(raf); raf = 0; seen = false; });

  const ready = document.fonts && document.fonts.load ? document.fonts.load('760 100px "Anybody"').catch(() => {}) : Promise.resolve();
  ready.then(() => { fit(); wake(); });
})();
