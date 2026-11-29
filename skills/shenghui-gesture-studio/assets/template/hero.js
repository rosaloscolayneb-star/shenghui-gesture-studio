(() => {
  'use strict';
  const hero = document.querySelector('.hero');
  const picture = document.querySelector('.hero-picture');
  const canvas = document.getElementById('hero-atmosphere');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const cssImage = getComputedStyle(picture).backgroundImage.match(/^url\(["']?(.*?)["']?\)$/);
  if (!cssImage || motion.matches) return;

  const gl = canvas.getContext('webgl', { alpha: false, antialias: false, powerPreference: 'low-power' });
  if (!gl) return;
  const vertex = `
    attribute vec2 a_position;
    varying vec2 v_uv;
    void main(){
      gl_Position = vec4(a_position,0.0,1.0);
      v_uv = vec2(a_position.x * .5 + .5, .5 - a_position.y * .5);
    }
  `;
  const fragment = `
    precision mediump float;
    uniform sampler2D u_image;
    uniform vec2 u_crop;
    uniform float u_time;
    uniform float u_scroll;
    uniform float u_aspect;
    uniform float u_pan_x;
    uniform float u_pan_y;
    uniform float u_pulse;
    varying vec2 v_uv;
    float random(vec2 cell){
      vec3 p = fract(vec3(cell.xyx) * .1031);
      p += dot(p, p.yzx + 17.17);
      return fract((p.x + p.y) * p.z);
    }
    float snow(vec2 view, float density, float speed){
      vec2 uv = view * density - vec2(u_time * speed * .24, u_time * speed);
      vec2 cell = floor(uv);
      float seed = random(cell);
      vec2 center = .22 + .56 * vec2(random(cell + .45), random(cell + 1.23));
      center.x += sin(u_time * speed + seed * 6.28) * .07;
      float radius = mix(.018, .046, seed);
      float distanceToFlake = length(fract(uv) - center);
      return (1.0 - smoothstep(radius * .38, radius * 1.9, distanceToFlake)) * smoothstep(.22, .95, seed);
    }
    void main(){
      float zoom = .969 - .003 * sin(u_time * .27);
      vec2 q = (v_uv - .5) * u_crop * zoom + .5;
      q.x += (1.0 - u_crop.x) * (u_pan_x - .5);
      q.y += (1.0 - u_crop.y) * (u_pan_y - .5) + u_scroll * .027;
      vec3 color = texture2D(u_image, q).rgb;
      float amber = smoothstep(.025,.23,color.r - color.b) * smoothstep(.27,.79,color.r);
      color += vec3(.34,.21,.085) * amber * u_pulse;
      vec2 sky = v_uv * vec2(u_aspect, 1.0);
      float flakes = snow(sky, 34.0, .48) * .23 + snow(sky, 18.0, .83) * .42;
      color = mix(color, vec3(.81,.88,.95), flakes * mix(.48,1.0,smoothstep(.10,.78,v_uv.x)));
      gl_FragColor = vec4(color,1.0);
    }
  `;
  function compile(type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    return gl.getShaderParameter(shader, gl.COMPILE_STATUS) ? shader : null;
  }
  const vs = compile(gl.VERTEX_SHADER, vertex);
  const fs = compile(gl.FRAGMENT_SHADER, fragment);
  if (!vs || !fs) return;
  const program = gl.createProgram();
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;
  gl.useProgram(program);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  const vertices = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, vertices);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 1,-1, -1,1, 1,1]), gl.STATIC_DRAW);
  const position = gl.getAttribLocation(program, 'a_position');
  gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
  gl.enableVertexAttribArray(position);
  const crop = gl.getUniformLocation(program, 'u_crop');
  const time = gl.getUniformLocation(program, 'u_time');
  const scroll = gl.getUniformLocation(program, 'u_scroll');
  const aspect = gl.getUniformLocation(program, 'u_aspect');
  const panXUniform = gl.getUniformLocation(program, 'u_pan_x');
  const panYUniform = gl.getUniformLocation(program, 'u_pan_y');
  const pulse = gl.getUniformLocation(program, 'u_pulse');
  gl.uniform1i(gl.getUniformLocation(program, 'u_image'), 0);

  const image = new Image();
  let focus = true;
  let active = 0;
  let loaded = false;
  let lastTime = 0;
  let elapsed = 0;
  let shown = false;
  let panX = 0.62;
  let panY = 0.5;
  function frame(now) {
    active = 0;
    if (!loaded || !focus || document.hidden || motion.matches) return;
    if (!lastTime || now - lastTime > 31) {
      elapsed += lastTime ? Math.min(68, now - lastTime) / 1000 : 0;
      lastTime = now;
      const bounds = picture.getBoundingClientRect();
      const ratio = Math.min(1.5, window.devicePixelRatio || 1, 2100 / bounds.width);
      const width = Math.max(1, Math.round(bounds.width * ratio));
      const height = Math.max(1, Math.round(bounds.height * ratio));
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
        gl.viewport(0, 0, width, height);
        const style = getComputedStyle(hero);
        panX = parseFloat(style.getPropertyValue('--hero-pan-x')) / 100;
        panY = parseFloat(style.getPropertyValue('--hero-pan-y')) / 100;
      }
      const fit = (bounds.width / bounds.height) / (image.naturalWidth / image.naturalHeight);
      gl.uniform2f(crop, Math.min(1,fit), Math.min(1,1/fit));
      gl.uniform1f(time, elapsed);
      gl.uniform1f(scroll, Math.max(0, Math.min(1, -bounds.top / bounds.height)));
      gl.uniform1f(aspect, bounds.width / bounds.height);
      gl.uniform1f(panXUniform, panX);
      gl.uniform1f(panYUniform, panY);
      gl.uniform1f(pulse, Number(hero.style.getPropertyValue('--holiday-pulse')) || 0);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      if (!shown) { canvas.dataset.ready = 'true'; shown = true; }
    }
    active = requestAnimationFrame(frame);
  }
  function restart() {
    if (!active && focus && loaded && !motion.matches && !document.hidden) {
      lastTime = 0;
      active = requestAnimationFrame(frame);
    }
  }
  new IntersectionObserver(([entry]) => {
    focus = entry.isIntersecting;
    restart();
  }, { rootMargin: '30px' }).observe(hero);
  document.addEventListener('visibilitychange', restart);
  motion.addEventListener('change', () => {
    if (motion.matches) { canvas.dataset.ready = 'false'; shown = false; }
    else restart();
  });
  canvas.addEventListener('webglcontextlost', () => {
    loaded = false;
    canvas.dataset.ready = 'false';
  });
  image.onload = () => {
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
    loaded = true;
    restart();
  };
  image.src = cssImage[1];
})();
