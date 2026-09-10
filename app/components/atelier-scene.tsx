'use client';

import { useEffect, useRef, useState } from 'react';

export const ATELIER_SCENES = [
  '/coming-soon/terrace.jpg',
  '/coming-soon/cafe.jpg',
  '/coming-soon/atelier.jpg',
  '/coming-soon/library-navy.jpg',
  '/coming-soon/veranda-cocoa.jpg',
];

/** A cinematic photographic scene with restrained shader motion and a scroll-driven camera. */
export function AtelierScene({ paused, chapter }: { paused: boolean; chapter: number }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [fallbackReady, setFallbackReady] = useState(ATELIER_SCENES.map((_, index) => index === 0));
  const fallbackChapter = fallbackReady[chapter] ? chapter : 0;
  const controls = useRef({ paused, chapter });
  useEffect(() => { controls.current = { paused, chapter }; }, [paused, chapter]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const gl = canvas.getContext('webgl', { alpha: false, antialias: false });
    if (!gl) return;
    const vertex = `attribute vec2 position; varying vec2 uv;
      void main(){uv=position*.5+.5;gl_Position=vec4(position,0.,1.);}`;
    const fragment = `precision highp float;
      varying vec2 uv;uniform sampler2D scene0;uniform sampler2D scene1;uniform sampler2D scene2;uniform sampler2D scene3;uniform sampler2D scene4;uniform vec4 weightsA;uniform float weightB;uniform vec2 viewport;uniform vec2 imageSize;
      uniform float time;uniform float journey;uniform float mood;
      void main(){
        float aspect=viewport.x/viewport.y;float sourceAspect=imageSize.x/imageSize.y;
        vec2 crop=aspect>sourceAspect?vec2(1.,sourceAspect/aspect):vec2(aspect/sourceAspect,1.);
        vec2 p=uv;
        float curtain=(1.-smoothstep(.10,.43,p.x))*smoothstep(.13,.55,p.y);
        p.x+=sin(p.y*8.+time*.32)*.0016*curtain;
        p.y+=sin(p.x*9.+time*.23)*.0007*curtain;
        float zoom=1.035+journey*.022;
        p=(p-.5)/zoom+.5;
        p.x+=sin(time*.065)*.002+journey*.006;
        vec2 origin=vec2(aspect<.8?.69:.5,.5);
        p=(p-.5)*crop+origin;
        vec3 color=texture2D(scene0,p).rgb*weightsA.x+texture2D(scene1,p).rgb*weightsA.y+texture2D(scene2,p).rgb*weightsA.z+texture2D(scene3,p).rgb*weightsA.w+texture2D(scene4,p).rgb*weightB;
        vec3 evening=color*vec3(.92,.84,.78);
        color=mix(color,evening,mood*.42);
        gl_FragColor=vec4(color,1.);
      }`;
    const shaders: WebGLShader[] = [];
    const compile = (type: number, source: string) => {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, source); gl.compileShader(shader); shaders.push(shader);
      return shader;
    };
    const program = gl.createProgram()!;
    gl.attachShader(program, compile(gl.VERTEX_SHADER, vertex));
    gl.attachShader(program, compile(gl.FRAGMENT_SHADER, fragment));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      shaders.forEach(shader => gl.deleteShader(shader)); gl.deleteProgram(program); return;
    }
    gl.useProgram(program);
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1,1,-1,-1,1,-1,1,1,-1,1,1]), gl.STATIC_DRAW);
    const position = gl.getAttribLocation(program, 'position');
    gl.enableVertexAttribArray(position); gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
    const textures = ATELIER_SCENES.map((_, index) => {
      const texture = gl.createTexture();
      gl.activeTexture(gl.TEXTURE0 + index);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      // Complete placeholder textures keep the first scene renderable while others load.
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, 1, 1, 0, gl.RGB, gl.UNSIGNED_BYTE, new Uint8Array([55,39,30]));
      gl.uniform1i(gl.getUniformLocation(program, `scene${index}`), index);
      return texture;
    });
    const uniforms = Object.fromEntries(['time','journey','mood','viewport','imageSize','weightsA','weightB'].map(name => [name, gl.getUniformLocation(program, name)]));
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
    let frame = 0, loaded = false, visible = true, disposed = false, contextLost = false;
    const onContextLost = () => { contextLost = true; canvas.style.opacity = "0"; };
    canvas.addEventListener("webglcontextlost", onContextLost);
    let elapsed = 0, previous = 0, lastDraw = 0, travel = 0, mood = 0;
    const ready = ATELIER_SCENES.map(() => false);
    const weights = ATELIER_SCENES.map((_, index) => Number(index === 0));
    const images = ATELIER_SCENES.map((src, index) => {
      const img = new Image();
      img.onload = () => {
        if (disposed || contextLost) return;
        gl.activeTexture(gl.TEXTURE0 + index);
        gl.bindTexture(gl.TEXTURE_2D, textures[index]);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img);
        if (index === 0) {
          gl.uniform2f(uniforms.imageSize, img.naturalWidth, img.naturalHeight);
          loaded = true;
        }
        ready[index] = true;
      };
      img.src = src;
      return img;
    });
    const observer = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; });
    observer.observe(canvas);
    const render = (now: number) => {
      frame = requestAnimationFrame(render);
      const dt = Math.min(now - previous, 50) / 1000;
      previous = now;
      if (contextLost || !loaded || !visible || document.hidden || now - lastDraw < 32) return;
      lastDraw = now;
      const rect = canvas.getBoundingClientRect();
      const ratio = Math.min(window.devicePixelRatio || 1, 1.5);
      const width = Math.round(rect.width * ratio), height = Math.round(rect.height * ratio);
      if (width !== canvas.width || height !== canvas.height) {
        canvas.width = width; canvas.height = height; gl.viewport(0, 0, width, height);
      }
      if (!controls.current.paused && !reduce.matches) {
        elapsed += dt;
        travel += (Math.min(window.scrollY / Math.max(window.innerHeight, 1), 3) - travel) * .06;
        mood += (controls.current.chapter / (ATELIER_SCENES.length - 1) - mood) * .025;
      }
      // User-driven chapter changes still work while ambient motion is paused.
      const target = ready[controls.current.chapter] ? controls.current.chapter : 0;
      weights.forEach((weight, index) => {
        weights[index] = reduce.matches ? Number(index === target) : weight + (Number(index === target) - weight) * .13;
      });
      gl.uniform4f(uniforms.weightsA, weights[0], weights[1], weights[2], weights[3]);
      gl.uniform1f(uniforms.weightB, weights[4]);
      gl.uniform1f(uniforms.time, elapsed);
      gl.uniform1f(uniforms.journey, reduce.matches ? 0 : travel);
      gl.uniform1f(uniforms.mood, reduce.matches ? 0 : mood);
      gl.uniform2f(uniforms.viewport, width, height);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
      canvas.style.opacity = '1';
    };
    frame = requestAnimationFrame(render);
    return () => {
      disposed = true; canvas.removeEventListener("webglcontextlost", onContextLost); images.forEach(img => { img.onload = null; }); cancelAnimationFrame(frame); observer.disconnect();
      gl.deleteBuffer(buffer); textures.forEach(texture => gl.deleteTexture(texture)); shaders.forEach(shader => gl.deleteShader(shader)); gl.deleteProgram(program);
    };
  }, []);

  return <>{ATELIER_SCENES.map((src, index) => <img key={src} className="atelier-scene-fallback" src={src} alt="" fetchPriority={index === 0 ? 'high' : 'low'} onLoad={() => setFallbackReady(ready => ready[index] ? ready : ready.map((value, i) => value || i === index))} style={{ opacity: fallbackChapter === index ? 1 : 0 }}/>) }<canvas ref={canvasRef} className="atelier-canvas"/></>;
}
