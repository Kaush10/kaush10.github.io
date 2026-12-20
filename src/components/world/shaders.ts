export const pigmentVertex = /* glsl */ `
  uniform float time, tall;
  varying vec3 p, n, ink;
  void main() {
    p = position;
    n = normal;
    ink = color.rgb;
    #ifdef STUDIO
      p.y += tall * step(p.z > -1.0 ? 2.45 : 2.1, p.y);
    #endif
    #ifdef WIND
      float breeze = sin(time*1.32 + p.x*.85 + p.z*.6) + .4*sin(time*2.4 + p.x*2.);
      p.x += breeze * min(.085, .024 * p.y);
      p.y += .018*sin(time*2.1 + p.x*3. + p.y*2.);
    #endif
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
  }
`;

export const pigmentFragment = /* glsl */ `
  varying vec3 p, n, ink;
  uniform sampler2D brush, contact;
  void main() {
    float nLen = length(n);
    vec3 normal = nLen > 1e-5 ? n / nLen : vec3(0.0, 1.0, 0.0);
    vec2 uv = vec2(p.x + p.z*.4, p.z + p.y);
    #if defined(STUDIO) || defined(TABLE)
      uv *= vec2(.34, 2.5);
      if (abs(normal.x) > .8) uv = vec2(p.y*.32, p.z*2.5);
    #endif
    float grain = texture2D(brush, uv).r - .55;
    vec2 sunUV = (p.xz + p.y*vec2(.65,.32))*.16;
    float dapple = texture2D(brush, sunUV).r + .13*sin(9.*sunUV.x+7.*sunUV.y);
    float sun = smoothstep(.46,.71,dapple+grain*.18);
    float diffuse = max(0., dot(normal, normalize(vec3(-.54,1.,-.22))));
    vec3 c = ink * (.81 + .23*diffuse + .38*grain);
    c *= mix(vec3(.85,.91,.99),vec3(1.24,1.13,.93),sun);
    #ifdef WIND
      c += sun * vec3(.16,.15,.015);
    #endif
    #ifdef STUDIO
      if (p.y < .01) {
        vec2 offset = abs(p.xz-vec2(.22,.2));
        float shadow = length(max(offset-vec2(1.95,.55),0.));
        float foot = length(abs(p.xz)-vec2(1.77,.43));
        c *= .42 + .58*smoothstep(0., .68, shadow + .075*grain);
        c *= .52 + .48*smoothstep(.07,.28,foot);
      }
    #endif
    #ifdef TURNTABLE
      vec2 v = p.xz-vec2(-.49,.08);
      float r = length(v);
      if (p.y > 1.059 && p.y < 1.061 && r < .338) {
        float groove = .035*sin(r*896.) + .035*sin(r*247.);
        vec2 vDir = v / max(r, 1e-4);
        float shine = pow(abs(dot(vDir, vec2(.85,.527))), 12.);
        c = vec3(.082,.081,.11) + groove + vec3(.24,.21,.17)*shine;
      } else if (p.y > 1.002 && p.y < 1.004) {
        c *= .52 + .48*smoothstep(.33,.385,r);
      }
    #endif
    #ifdef TABLE
      c *= texture2D(contact, p.xz/vec2(4.12,1.26)+.5).r;
    #endif
    #ifdef LANTERN
      c = ink*1.16 + vec3(.16,.1,.04)*(1.-abs(normal.z));
    #endif
    if (p.y > .78 && p.y < 1.05) {
      c += vec3(.9,.29,.02)*exp(-length(p-vec3(-.866,1.012,.36))*35.);
    }
    float lamp = length(p-vec3(-1.9,2.09,-.78));
    c += vec3(.35,.14,.03)*exp(-lamp*2.15);
    float depth = length(p-cameraPosition);
    float mist = smoothstep(5.,21.,depth+grain*.8);
    vec3 sky = mix(vec3(.69,.84,.73),vec3(1.,.97,.76),smoothstep(0.,6.,p.y));
    c = mix(c,sky,mist);
    c += vec3(1.,.83,.44) * .19 * smoothstep(3.,12.,depth) * smoothstep(.1,4.,p.y);
    gl_FragColor = vec4(c,1.);
  }
`;

export const pondShader = {
  uniforms: {
    time: { value: 0 },
    textureMatrix: { value: null },
    tDiffuse: { value: null },
    color: { value: null },
  },
  vertexShader: /* glsl */ `
    uniform float time;
    uniform mat4 textureMatrix;
    varying vec4 reflection;
    varying vec2 pond;
    void main(){
      pond = position.xy;
      vec3 p = position;
      p.z += .009*sin(p.x*5.+p.y*11.+time*1.6) + .006*sin(p.y*19.-time);
      reflection = textureMatrix * vec4(p,1.);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(p,1.);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float time;
    varying vec4 reflection;
    varying vec2 pond;
    void main(){
      float wave = sin(pond.y*26.+time*1.9+sin(pond.x*5.)) + sin(pond.y*53.-time+pond.x*3.);
      wave += .55*sin(pond.y*107.+sin(pond.x*11.+time));
      float safeW = reflection.w < 0.0 ? min(reflection.w, -1e-4) : max(reflection.w, 1e-4);
      vec2 uv = clamp(reflection.xy / safeW + vec2(.002, .009) * wave, vec2(0.0), vec2(1.0));
      vec3 mirror = texture2D(tDiffuse,uv).rgb;
      vec3 c = mix(vec3(.13,.48,.46), mirror, .61);
      c += vec3(.9,.96,.72)*(.036*wave + smoothstep(1.99,2.55,wave)*.31);
      gl_FragColor = vec4(c,1.);
    }
  `,
};
