const vertex = `
  attribute vec2 position;
  varying vec2 uv;
  void main() {
    uv = position * .5 + .5;
    gl_Position = vec4(position, 0., 1.);
  }
`;

const fragment = `
  precision highp float;
  varying vec2 uv;
  uniform vec2 resolution;
  uniform vec2 pointer;
  uniform vec2 titleBand;
  uniform vec2 titleSpan;
  uniform float time;
  uniform float scene;

  const vec3 black = vec3(.009, .014, .013);
  const vec3 bronze = vec3(.81, .465, .202);
  const vec3 sage = vec3(.315, .575, .497);
  const vec3 gold = vec3(1., .812, .527);
  const vec3 pearl = vec3(.84, .97, .867);

  float glow(float x) { return 1. / (1. + x*x); }
  float grain(vec2 p) {
    return fract(52.982 * fract(dot(p, vec2(.06711056, .00583715)))) - .5;
  }
  vec3 metal(vec2 p, float t, float warmth) {
    p += vec2(-.22 * t, .15 * t);
    p += vec2(.36 * sin(p.y * 2.3 + t * .85) - .22 * cos(p.x * 1.9 + t * .55),
              .32 * cos(p.x * 2.2 - t * .72) + .24 * sin(p.y * 1.9 - t * .48));
    float phase = p.y * 3.1 - p.x * 1.65 + 1.12 * cos(p.x * 2.5 - p.y * 1.4 + t * .58) + .45 * t;
    float wave = sin(phase);
    float tint = smoothstep(-.48, .55, cos(phase * .62 + p.x * 1.8 - t * .38) + warmth);
    vec3 base = mix(sage, bronze, tint);
    vec3 edge = mix(pearl, gold, tint);
    float light = .34 + .66 * smoothstep(-.75, .98, sin(p.x * 2.4 + p.y * 1.8 - t * .52));
    float ridge = wave - .36;
    vec3 body = base * (.46 * smoothstep(-.68, .48, wave) + .54 * glow(ridge * 3.1));
    body += edge * (.26 * glow((ridge + .12) * 8.5) + .3 * glow((ridge + .14) * 26.));
    body += base * glow((wave + .82) * 5.5) * .22;
    return black + body * light;
  }

  void main() {
    float aspect = resolution.x / resolution.y;
    float t = .62 * time;
    float about = smoothstep(0., 1., scene) - smoothstep(1., 2., scene);
    float work = smoothstep(1., 2., scene) - smoothstep(2., 3., scene);
    float closing = smoothstep(2., 3., scene);
    float warmth = .12 + work * .35 - about * .64 + closing * .39;
    vec2 mouse = pointer * vec2(aspect, 1.);
    vec2 p = (uv - .5) * vec2(aspect, 1.);
    vec2 delta = p - mouse;
    p += .045 * delta * glow(dot(delta,delta)*9.) - mouse * .046;
    p.y += .085 * sin(p.x * 3.2 + t * .8) + scene * .045;
    vec3 color = metal(p * 1.48 + vec2(.22, -.45 + .16 * scene), t, warmth);

    float radius = mix(.664, .92, smoothstep(.46, 1.4, aspect));
    float left = mix(.06, .33, smoothstep(.46, 1.38, aspect));
    vec2 center = vec2(radius + (left - .5) * aspect, .515);
    center += mouse * .11 + vec2(.048 * sin(t * .75), .042 * cos(t * .88));
    center += vec2(-.31 * work - .63 * about + .09 * closing, -.68 * work - .975 * about - .21 * closing);
    vec2 q = (p - center) / radius;
    q.x += .045 * sin(2.6 * q.y + t * .82 + .55 * scene);
    q.y += .038 * sin(3.2 * q.x - t * .72);
    float r = length(q);
    float edge = r - 1.;
    float shine = .5 + .5 * sin(q.x * 5.5 - q.y * 3.6 + t * .95);
    float arc = smoothstep(-.45, .85, -q.x * .65 - q.y * .55);
    vec3 rim = mix(vec3(.54,.78,.65), gold, smoothstep(-.72,.5, q.y - q.x + warmth + .4*sin(t * .7)));
    color *= .24 + .76 * smoothstep(.0,.12,edge);
    color += rim * glow((edge - .022) * 44.) * (.14 + .2 * shine);
    if (r < 1.) {
      float z = sqrt(max(0.,1. - r*r));
      float fresnel = pow(1. - z, 2.1);
      float bend = .26 + .52 * z + .07 * sin(2.4 * scene);
      vec2 refraction = p * .95 + q * bend + vec2(.52, -.42 + .22 * scene);
      vec2 rotation = vec2(q.x - q.y, q.x + q.y);
      vec3 through = metal(refraction * 1.48, t + 1.35, warmth);
      vec3 reflection = metal(rotation * (.68 + .85 * fresnel) + vec2(1.4, .25), t * .9, -warmth * .6);
      vec3 glass = mix(through, reflection, .16 + .64 * fresnel);
      float meniscus = r - .79 + .06 * sin(2.6 * q.x - 3.2 * q.y + t * .85);
      glass += rim * glow(11. * meniscus) * (.14 + .26 * shine);
      glass *= 1. - .68 * smoothstep(.9,.995,r);
      glass += reflection * glow((edge + .075)*30.) * 1.05;
      glass += rim * glow((edge + .022)*68.) * (.3 + .38 * arc + .22 * shine);
      glass += vec3(.65,.41,.22) * glow((edge + .03)*56.) * .48;
      color = glass;
    }
    color += rim * (.32 + .48 * arc + .32 * shine) * glow((edge + .004) * 115.);
    color += vec3(.96,.92,.76) * glow(edge * 210.) * (.3 + .22 * arc);
    float margin = smoothstep(.12, .42, abs(uv.y - .51));
    float gutter = mix(.12, .31, smoothstep(.5, 1.38, aspect));
    float corners = smoothstep(gutter - .12, gutter, abs(uv.x - .5)) * margin;
    corners *= max(smoothstep(.5, .78, uv.y), 1. - smoothstep(.13, .4, uv.x));
    float shade = 1. - .34 * corners - .14 * (1. - margin);
    float hero = 1. - smoothstep(0., .86, scene);
    color *= shade * (.22 + .18 * about + .38 * closing + .84 * hero);
    float ceiling = mix(.28, .48, hero) + .46 * (margin - corners) * hero;
    float y = 1. - uv.y;
    float outsideY = max(titleBand.x - y, y - titleBand.y);
    float outsideX = max(titleSpan.x - uv.x, uv.x - titleSpan.y);
    float outside = max(outsideY, outsideX);
    float behindType = .39 - .29 * smoothstep(0., .53, scene);
    ceiling = mix(min(ceiling, behindType), ceiling, smoothstep(0., .12, outside));
    float navBrand = (1. - smoothstep(.24, .42, uv.x)) * smoothstep(.76, .9, uv.y);
    float navLinks = smoothstep(.62, .8, uv.x) * smoothstep(.54, .74, uv.y);
    float badgeCorner = (1. - smoothstep(.18, .38, uv.x)) * (1. - smoothstep(.12, .28, uv.y));
    ceiling = mix(ceiling, min(ceiling, behindType), max(max(navBrand, navLinks), badgeCorner));
    float brightness = sqrt(dot(color * color, vec3(.213,.715,.072)));
    color *= min(1., ceiling / max(.001, brightness));
    color += grain(gl_FragCoord.xy) * .018;
    gl_FragColor = vec4(max(color,0.),1.);
  }
`;

export function createAtmosphere(surface, initialScene) {
  if (!surface) return;
  const canvas = surface.querySelector('canvas');
  let gl;
  try {
    gl = canvas.getContext('webgl', {alpha:false, antialias:false, depth:false, powerPreference:'low-power'});
  } catch { return; }
  if (!gl) return;
  let uniforms, lastTime = 0, lastScene = initialScene;
  function shader(type, code) {
    const item = gl.createShader(type);
    gl.shaderSource(item, code);
    gl.compileShader(item);
    if (!gl.getShaderParameter(item, gl.COMPILE_STATUS)) {
      const reason = gl.getShaderInfoLog(item);
      gl.deleteShader(item);
      throw new Error(reason);
    }
    return item;
  }
  function resize() {
    const {clientWidth: w, clientHeight: h} = surface;
    if (!w || !h) return;
    const dpr = Math.min(window.devicePixelRatio, 2);
    const scale = Math.min(dpr, Math.sqrt(1650000 / (w*h)));
    const width = Math.round(w * scale), height = Math.round(h * scale);
    if (canvas.width === width && canvas.height === height) return;
    canvas.width = width;
    canvas.height = height;
    gl.viewport(0,0,width,height);
  }
  function draw(time, scene, x, y, titleTop = -1, titleBottom = -1, titleLeft = -1, titleRight = -1) {
    if (!uniforms) return;
    lastTime = time;
    lastScene = scene;
    gl.uniform2f(uniforms.resolution, canvas.width, canvas.height);
    gl.uniform2f(uniforms.pointer, x, y);
    gl.uniform2f(uniforms.titleBand, titleTop, titleBottom);
    gl.uniform2f(uniforms.titleSpan, titleLeft, titleRight);
    gl.uniform1f(uniforms.time, time);
    gl.uniform1f(uniforms.scene, scene);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  function init() {
    try {
      const program = gl.createProgram();
      for (const [type, code] of [[gl.VERTEX_SHADER,vertex], [gl.FRAGMENT_SHADER,fragment]]) {
        const item = shader(type, code);
        gl.attachShader(program, item);
        gl.deleteShader(item);
      }
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
      gl.useProgram(program);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 3,-1, -1,3]), gl.STATIC_DRAW);
      const position = gl.getAttribLocation(program, 'position');
      gl.enableVertexAttribArray(position);
      gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
      uniforms = {};
      for (const name of ['resolution','pointer','titleBand','titleSpan','time','scene']) uniforms[name] = gl.getUniformLocation(program,name);
      resize();
      draw(lastTime,lastScene,0,0);
      surface.classList.add('ready');
    } catch (error) {
      uniforms = null;
      surface.classList.remove('ready');
      console.warn('Using the static atmosphere.', error.message);
    }
  }
  canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    uniforms = null;
    surface.classList.remove('ready');
  });
  canvas.addEventListener('webglcontextrestored', init);
  init();
  return {resize, draw};
}
