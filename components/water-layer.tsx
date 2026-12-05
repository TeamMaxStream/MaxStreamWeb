"use client";

import { useEffect, useRef, useState } from "react";

const MAX_DROPS = 10;

const VERT = `
attribute vec2 a_pos;
void main() {
  gl_Position = vec4(a_pos, 0.0, 1.0);
}
`;

const FRAG = `
precision mediump float;

uniform vec2 u_res;
uniform float u_time;
uniform float u_dark;
uniform vec4 u_drops[10];

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
    mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    v += a * noise(p);
    p *= 2.03;
    a *= 0.5;
  }
  return v;
}

void main() {
  vec2 uv = gl_FragCoord.xy / u_res;
  float aspect = u_res.x / u_res.y;
  vec2 p = vec2(uv.x * aspect, uv.y);
  float t = u_time;

  // Slow ambient current.
  vec2 q = p * 2.0 + vec2(t * 0.035, -t * 0.045);
  float n = fbm(q + fbm(q * 1.6 - t * 0.03));
  float caustic = pow(clamp(1.0 - abs(n * 2.0 - 1.0), 0.0, 1.0), 7.0);

  // Droplet rings.
  float ripple = 0.0;
  float glow = 0.0;
  for (int i = 0; i < 10; i++) {
    vec4 d = u_drops[i];
    float age = t - d.z;
    if (d.w > 0.0 && age >= 0.0 && age < 5.0) {
      vec2 c = vec2(d.x * aspect, d.y);
      float dist = length(p - c);
      float radius = age * 0.5;
      float ring = exp(-pow((dist - radius) * 9.0, 2.0));
      float wave = sin((dist - radius) * 28.0 - age * 1.5);
      float fade = exp(-age * 0.8) * exp(-dist * 1.6) * d.w;
      ripple += wave * ring * fade;
      glow += exp(-dist * 12.0) * exp(-age * 1.8) * d.w;
    }
  }

  float light = caustic * 0.55 + abs(ripple) * 0.9 + glow * 0.8;
  vec3 col = mix(
    vec3(0.72, 0.13, 0.18),
    vec3(1.0, 0.52, 0.48),
    clamp(light + n * 0.35, 0.0, 1.0)
  );
  float alpha =
    (0.018 + caustic * 0.075 + abs(ripple) * 0.32 + glow * 0.30) * u_dark;
  gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.42));
}
`;

type Splash = { id: number; x: number; y: number };

export default function WaterLayer() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [splashes, setSplashes] = useState<Splash[]>([]);
  const splashId = useRef(0);

  // Click feedback above the page: two thin rings that expand and fade.
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const onDown = (e: PointerEvent) => {
      const id = ++splashId.current;
      setSplashes((prev) => [...prev.slice(-4), { id, x: e.clientX, y: e.clientY }]);
      window.setTimeout(() => {
        setSplashes((prev) => prev.filter((s) => s.id !== id));
      }, 1000);
    };

    window.addEventListener("pointerdown", onDown, { passive: true });
    return () => window.removeEventListener("pointerdown", onDown);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const gl = canvas.getContext("webgl", {
      alpha: true,
      antialias: false,
      depth: false,
      stencil: false,
      premultipliedAlpha: false,
      powerPreference: "low-power",
    });
    if (!gl) return;

    const compile = (type: number, src: string) => {
      const shader = gl.createShader(type);
      if (!shader) return null;
      gl.shaderSource(shader, src);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        gl.deleteShader(shader);
        return null;
      }
      return shader;
    };

    const vs = compile(gl.VERTEX_SHADER, VERT);
    const fs = compile(gl.FRAGMENT_SHADER, FRAG);
    const program = gl.createProgram();
    if (!vs || !fs || !program) return;

    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;
    gl.useProgram(program);

    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 3, -1, -1, 3]),
      gl.STATIC_DRAW,
    );
    const aPos = gl.getAttribLocation(program, "a_pos");
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.clearColor(0, 0, 0, 0);

    const uRes = gl.getUniformLocation(program, "u_res");
    const uTime = gl.getUniformLocation(program, "u_time");
    const uDark = gl.getUniformLocation(program, "u_dark");
    const uDrops = gl.getUniformLocation(program, "u_drops");

    const drops = new Float32Array(MAX_DROPS * 4);
    let slot = 0;
    const start = performance.now();
    const now = () => (performance.now() - start) / 1000;

    const drop = (x: number, y: number, strength: number) => {
      const i = slot * 4;
      slot = (slot + 1) % MAX_DROPS;
      drops[i] = x;
      drops[i + 1] = 1 - y; // shader origin is bottom-left
      drops[i + 2] = now();
      drops[i + 3] = strength;
    };

    const resize = () => {
      const w = Math.max(1, window.innerWidth);
      const h = Math.max(1, window.innerHeight);
      // Render below CSS resolution: water is soft, and this keeps the
      // full-screen shader cheap on high-DPI screens.
      const scale = Math.min(0.6, Math.sqrt(1_200_000 / (w * h)));
      canvas.width = Math.round(w * scale);
      canvas.height = Math.round(h * scale);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(uRes, canvas.width, canvas.height);
    };
    resize();

    let dark = document.documentElement.classList.contains("dark");
    const syncTheme = () => {
      dark = document.documentElement.classList.contains("dark");
    };
    const themeObserver = new MutationObserver(syncTheme);
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });

    // Input: light ripples while moving, a strong splash on click, and a
    // rolling wake while scrolling.
    let lastMove = 0;
    let lastPointer = { x: 0.5, y: 0.5 };
    const onMove = (e: PointerEvent) => {
      lastPointer = { x: e.clientX / window.innerWidth, y: e.clientY / window.innerHeight };
      const t = performance.now();
      if (t - lastMove < 110 || e.pointerType === "touch") return;
      lastMove = t;
      drop(lastPointer.x, lastPointer.y, 0.32);
    };

    let lastScrollY = window.scrollY;
    let lastScrollDrop = 0;
    const onScroll = () => {
      const t = performance.now();
      const velocity = Math.abs(window.scrollY - lastScrollY);
      lastScrollY = window.scrollY;
      if (t - lastScrollDrop < 130) return;
      lastScrollDrop = t;
      const strength = Math.min(0.85, 0.22 + velocity * 0.006);
      drop(
        lastPointer.x * 0.6 + Math.random() * 0.4,
        0.94,
        strength,
      );
    };

    const onDown = (e: PointerEvent) => {
      drop(e.clientX / window.innerWidth, e.clientY / window.innerHeight, 1);
      // A few satellite droplets make the click feel like a small splash.
      window.setTimeout(() => {
        drop(
          e.clientX / window.innerWidth + (Math.random() - 0.5) * 0.05,
          e.clientY / window.innerHeight + (Math.random() - 0.5) * 0.05,
          0.55,
        );
      }, 90);
    };

    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerdown", onDown, { passive: true });
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", resize);

    // Two ambient drops so the surface is alive before any interaction.
    drop(0.3, 0.75, 0.5);
    drop(0.72, 0.4, 0.4);

    let raf = 0;
    let lastFrame = 0;
    const loop = (t: number) => {
      raf = requestAnimationFrame(loop);
      // ~30fps is enough for slow water and leaves headroom for scrolling.
      if (t - lastFrame < 32) return;
      lastFrame = t;
      gl.uniform1f(uTime, now());
      gl.uniform1f(uDark, dark ? 1 : 0.72);
      gl.uniform4fv(uDrops, drops);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(raf);
      themeObserver.disconnect();
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", resize);
      gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
    };
  }, []);

  return (
    <>
      <canvas
        ref={canvasRef}
        aria-hidden
        className="pointer-events-none fixed inset-0 z-0 h-full w-full"
      />
      <div
        aria-hidden
        className="pointer-events-none fixed inset-0 z-[45] overflow-hidden"
      >
        {splashes.map((s) => (
          <span
            key={s.id}
            className="absolute"
            style={{ left: s.x, top: s.y }}
          >
            <span className="water-ring" />
            <span className="water-ring water-ring-late" />
          </span>
        ))}
      </div>
    </>
  );
}
