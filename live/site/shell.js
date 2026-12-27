// Pip • modelling units are 1/540 of the frame. +Z faces the viewer.
// Lofted shells, rigid links and visor-local emissive display. No image textures.
import * as T from "./three-pip.js";
const vertexShader = `
varying vec3 n,v,p;
void main(){
 vec4 view=modelViewMatrix*vec4(position,1.);
 n=normalMatrix*normal;
 v=-view.xyz;p=position;
 gl_Position=projectionMatrix*view;
}`;
const fragmentShader = `
varying vec3 n,v,p;
uniform vec3 paint,look,express;
uniform float kind,thrust;
float box(vec2 a,vec2 b,float blur){vec2 q=abs(a)-b;return 1.-smoothstep(-blur,blur,max(q.x,q.y));}
float capsule(vec2 a, vec2 size){
 float r=min(size.x,size.y);
 return length(max(abs(a)-size+r,0.))-r;
}
void main(){
 vec3 N=normalize(n),V=normalize(v);
 if(!gl_FrontFacing) N=-N;
 vec3 R=reflect(-V,N);
 float edge=pow(1.-max(dot(N,V),0.),3.);
 float blur=kind==1.?0.06:0.132;
 float pane=box(R.xy-vec2(-.18,.75),vec2(.57,.096),blur)*smoothstep(-.42,.08,R.z);
 float key=box(R.xy-vec2(-.67,.62),vec2(.115,.175),blur)*smoothstep(-.24,.13,R.z);
 float strip=box(R.xy-vec2(.83,.21),vec2(.09,.44),blur)*smoothstep(-.57,.02,R.z);
 float rim=pow(max(0.,dot(R,normalize(vec3(.44,.77,-.59)))),18.);
 float left=pow(max(0.,dot(R,normalize(vec3(-.85,.28,-.36)))),36.);
 float lambert=dot(N,normalize(vec3(-.38,.85,.46)));
 vec3 light=vec3(.99,.95,.92)*(.5+.52*smoothstep(-.85,.8,lambert)) + vec3(.19,.18,.21)*max(0.,N.x);
 vec3 spec=vec3(.86,.9,1.)*(pane*.38+strip*.28+rim*.82)+vec3(1.,.84,.65)*(key*.86+left*.8);
 float ao=1.;
 if(kind==2.)ao=smoothstep(0.,48.,-p.y+42.)*.65+.35;
 vec3 col=paint*light*ao+spec*(.52+.32*ao)+edge*vec3(.33,.28,.28);
 if(kind==2. && p.y < -36.+.4*abs(p.x)) col=vec3(.13,.1,.09)*light+.28*spec;
 if(kind==3.)col=paint*(.55+.42*lambert)+spec*.5+vec3(.16,.145,.16)*pow(max(N.y,0.),4.)+edge*.18;
 if(kind==4.)col=paint;
 if(kind==5.)col=mix(vec3(1.,.31,.04),vec3(1.,1.,.82),thrust);
 if(kind==1.){
  col=vec3(.084,.065,.066)+vec3(.074,.082,.11)*max(N.y,0.)+edge*vec3(.3,.23,.19);
  col+=spec*vec3(.54,.53,.55)+vec3(1.,.56,.18)*pow(max(0.,dot(R,normalize(vec3(-.88,.24,.12)))),80.);
  vec2 q=p.xy-vec2(look.x*23.,look.y*16.-3.);
  float side=sign(q.x);
  q.x=abs(q.x)-50.;
  q.y-=express.y*side*5.;
  q.y+=express.x*(.034*min(q.x*q.x,345.)-5.)+express.z*q.x*.25;
  vec2 size=mix(vec2(11.+express.z*2.,31.+side*express.y*8.-express.z*6.),vec2(21.,6.),express.x);
  size=mix(size,vec2(15.,3.0),look.z);
  float d=capsule(q,size);
  float a=max(0.55,fwidth(d)*.6);
  col+=vec3(.51,.27,.099)*exp(-max(d,0.)*.102)*(1.-look.z*.56);
  col=mix(col,vec3(1.,.988,.872)-look.z*vec3(.06,.15,.23),1.-smoothstep(-a,a,d));
 }
 gl_FragColor=vec4(col,1.);
}`;
const V = (x, y, z) => new T.Vector3(x, y, z);
function place(parent, o, x = 0, y = 0, z = 0) {
  parent.add(o);
  o.position.set(x, y, z);
  return o;
}
function link(...a) {
  return place(a[0], new T.Group(), ...a.slice(1));
}
function part(root, geo, mat, ...xyz) {
  return place(root, new T.Mesh(geo, mat), ...xyz);
}
const power = (v, t) => Math.sign(v) * Math.pow(Math.abs(v), t);
// The cross sections blend the rectangular visor into a rounder rear casing.
function loft(rings) {
  const pos = [],
    idx = [],
    samples = 80;
  for (const [i, [z, x, y, k = 0.62]] of rings.entries()) {
    for (let j = 0; j < samples; j++) {
      let a = (2 * Math.PI * j) / samples;
      pos.push(x * power(Math.cos(a), k), y * power(Math.sin(a), k), z);
      if (i) {
        const l = (i - 1) * samples + j,
          r = (i - 1) * samples + ((j + 1) % samples);
        idx.push(l, r, r + samples, l, r + samples, l + samples);
      }
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}
function cable(parent, points, r, m, closed = false) {
  const curve = new T.CatmullRomCurve3(
    points.map((p) => V(...p)),
    closed,
  );
  return part(parent, new T.TubeGeometry(curve, points.length * 5, r, 6, closed), m);
}
export function createPip(canvas) {
  const gl = canvas.getContext("webgl2", { antialias: true, alpha: true, powerPreference: "low-power" });
  if (!gl) throw Error("WebGL2 unavailable");
  const renderer = new T.WebGLRenderer({ canvas, context: gl, alpha: true, antialias: true });
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera((2 * Math.atan(281 / 1760) * 180) / Math.PI, 1, 1, 2300);
  camera.position.z = 1760;
  const look = V(0, 0, 0),
    express = V(0, 0, 0),
    thrust = { value: 0.7 };
  function finish(rgb, kind = 0) {
    return new T.ShaderMaterial({
      vertexShader,
      fragmentShader,
      side: T.DoubleSide,
      uniforms: {
        paint: { value: V(...rgb) },
        kind: { value: kind },
        look: { value: look },
        express: { value: express },
        thrust,
      },
    });
  }
  const shell = finish([1, 0.36, 0.019]),
    chest = finish([1, 0.38, 0.025], 2),
    shadow = finish([0.37, 0.13, 0.02], 3),
    black = finish([0.111, 0.077, 0.064], 3),
    metal = finish([0.25, 0.21, 0.195], 3),
    ivory = finish([1, 0.93, 0.83]),
    white = finish([1, 0.96, 0.89], 4),
    lens = finish([0, 0, 0], 1),
    lamp = finish([1, 1, 0.8], 5);
  const ballGeo = new T.SphereGeometry(1, 32, 20);
  function ball(root, x, y, z, w, h, d, m) {
    const o = part(root, ballGeo, m, x, y, z);
    o.scale.set(w, h, d);
    return o;
  }
  function disk(root, y, r1, r2, h, m) {
    return part(root, new T.CylinderGeometry(r1, r2, h, 48), m, 0, y, 0);
  }
  const rig = link(scene, 0, -61, 0),
    neck = link(rig, 0, -3, 0),
    head = link(neck, 0, 124, 0);
  part(
    head,
    loft([
      [-145, 0.01, 0.01],
      [-141, 80, 63],
      [-130, 126, 84],
      [-112, 155, 104],
      [-83, 174, 117],
      [-47, 184, 122],
      [-8, 185, 124],
      [39, 182, 122],
      [79, 172, 115],
      [96, 164, 109],
      [110, 151, 99],
      [114, 144, 94],
      [114, 140, 90],
    ]),
    shell,
  );
  part(
    head,
    loft([
      [111, 147, 96],
      [115, 144, 94],
      [118, 140, 91],
      [118, 135, 86],
    ]),
    black,
  );
  part(
    head,
    loft([
      [116, 139, 90],
      [121, 137, 88],
      [127, 132, 84],
      [132, 121, 77],
      [137, 100, 64],
      [141, 74, 48],
      [144, 36, 24],
      [145, 0.01, 0.01],
    ]),
    lens,
  );
  const seam = [];
  for (let i = 0; i < 64; i++) {
    let a = (i * Math.PI) / 32;
    seam.push([183 * power(Math.cos(a), 0.62), 122.7 * power(Math.sin(a), 0.62), 38]);
  }
  cable(head, seam, 0.84, shadow, true);
  const arms = [],
    wrists = [],
    ears = [];
  for (const s of [-1, 1]) {
    const ear = link(head, s * 116, 96, -5);
    ears.push(ear);
    const shape = new T.Shape();
    shape.moveTo(-49, 1);
    shape.quadraticCurveTo(-12, 62, 10, 78);
    shape.quadraticCurveTo(24, 90, 32, 74);
    shape.quadraticCurveTo(44, 49, 46, 0);
    shape.lineTo(-49, 1);
    const earShell = part(
      ear,
      new T.ExtrudeGeometry(shape, { depth: 26, bevelSize: 5, bevelThickness: 6, bevelSegments: 4 }),
      shell,
      0,
      0,
      -14,
    );
    const inner = part(
      ear,
      new T.ExtrudeGeometry(shape, { depth: 2, bevelSize: 2, bevelThickness: 2, bevelSegments: 3 }),
      black,
      2,
      14,
      18,
    );
    inner.scale.set(0.73, 0.69, 1);
    ear.scale.x = s;
    ear.rotation.y = s * 0.13;
    const cap = link(head, 171 * s, -16, 0);
    cap.rotation.z = (-s * Math.PI) / 2;
    for (const [y, r1, r2, h, m] of [
      [8, 58, 67, 21, black],
      [22, 48, 56, 14, metal],
      [30, 45, 45, 4, black],
      [34, 38, 41, 6, shell],
      [38, 31, 32, 3, metal],
    ])
      disk(cap, y, r1, r2, h, m);
    for (const u of [0, 24]) {
      const pos = [],
        ix = [];
      for (let i = 0; i <= 22; i++) {
        let t = i / 22;
        for (const offset of [0, 13]) {
          const z = -31 + u + offset + 86 * t;
          // Stripes follow the rounded casing from the crown down the side.
          const a = 0.93 - 0.56 * t;
          const blend = Math.max(0, (z - 32) / 65);
          pos.push(
            s * (186 - 19 * blend * blend) * power(Math.cos(a), 0.62),
            (125 - 13 * blend * blend) * power(Math.sin(a), 0.62),
            z,
          );
        }
        if (i) {
          let j = 2 * i;
          ix.push(j - 2, j - 1, j, j, j - 1, j + 1);
        }
      }
      const g = new T.BufferGeometry();
      g.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
      g.setIndex(ix);
      g.computeVertexNormals();
      part(head, g, white);
    }
    for (const a of [-1, 1]) ball(head, 177 * s, 32 * a - 20, 63, 4, 4, 4, black);
    cable(
      head,
      [
        [49 * s, 98, 110],
        [53 * s, 115, 78],
        [56 * s, 122, 40],
        [58 * s, 123, 0],
        [58 * s, 121, -43],
      ],
      0.8,
      shadow,
    );
    const arm = link(rig, s * 75, -42, 0);
    arms.push(arm);
    ball(arm, 0, 0, 0, 21, 24, 23, black);
    disk(arm, -18, 19, 18, 48, metal);
    disk(arm, -35, 18, 18, 7, black);
    disk(arm, -43, 16, 17, 10, metal);
    const guard = part(arm, new T.SphereGeometry(1, 32, 16, 0, 2 * Math.PI, 0, 1.61), shell, 0, 0, 0);
    guard.scale.set(27, 38, 29);
    ball(arm, 0, 9, 28, 3, 3, 2.5, metal);
    ball(arm, 0, -59, 0, 21, 21, 21, black);
    // Rotate the glove around the existing ball joint, preserving the rest geometry.
    const wrist = link(arm, 0, -59, 0);
    wrists.push(wrist);
    ball(wrist, 0, -3, 0, 25, 21, 24, ivory);
    ball(wrist, 0, -16, 6, 20, 14, 16, black);
    ball(wrist, s * 2, -19, 7, 20, 13, 16, ivory);
    ball(wrist, -s * 15, -7, 15, 10, 11, 12, black);
    ball(wrist, -s * 17, -8, 19, 9, 9, 10, ivory);
  }
  disk(rig, -7, 35, 35, 42, black);
  disk(rig, -16, 37, 37, 6, metal);
  ball(rig, 0, -86, 0, 59, 64, 49, black);
  disk(rig, -116, 54, 45, 30, metal);
  disk(rig, -135, 46, 38, 13, black);
  disk(rig, -146, 39, 29, 12, metal);
  disk(rig, -153, 29, 25, 5, lamp);
  const suit = part(
    rig,
    loft([
      [-59, 0.1, 0.1],
      [-53, 38, 35],
      [-36, 61, 50],
      [0, 70, 53],
      [35, 60, 47],
      [51, 42, 36],
      [56, 25, 25],
      [58, 0.01, 0.01],
    ]),
    chest,
    0,
    -61,
    0,
  );
  cable(
    rig,
    [
      [-62, -83, 20],
      [-46, -83, 48],
      [-30, -103, 48],
      [0, -107, 47],
      [30, -103, 48],
      [46, -83, 48],
      [62, -83, 20],
    ],
    1.6,
    shadow,
  );
  cable(
    rig,
    [
      [0, -47, 57],
      [-14, -52, 57],
      [-10, -68, 58],
      [0, -77, 58],
      [10, -68, 58],
      [14, -52, 57],
    ],
    1.85,
    white,
    true,
  );
  for (const s of [-1, 1]) ball(rig, s * 33, -88, 53, 3, 3, 3, black);
  const jet = part(
    rig,
    new T.PlaneGeometry(112, 64),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      uniforms: { thrust },
      vertexShader,
      fragmentShader: `varying vec3 p;uniform float thrust;void main(){float d=length(p.xy/vec2(47.,27.));gl_FragColor=vec4(1.,.39,.05,thrust*pow(max(0.,1.-d),2.));}`,
    }),
    0,
    -154,
    12,
  );
  let pixels = 0;
  function draw(p) {
    if (p.res !== pixels) {
      pixels = p.res;
      renderer.setSize(pixels, pixels, false);
    }
    rig.rotation.set(p.lean, p.turn, -p.bank, "ZXY");
    neck.rotation.set(p.pitch, p.yaw, -p.tilt, "ZXY");
    look.set(p.x, -p.y, p.blink);
    express.set(p.smile, p.think, p.alert);
    thrust.value = p.power;
    for (const [i, s] of [
      [0, -1],
      [1, 1],
    ]) {
      arms[i].rotation.set(
        -0.31 - p.reach * (p.side === s ? 1 : 0),
        0,
        s * (0.48 + p.spread + (p.side === s ? p.wave : 0)) + p.drag,
        "ZXY",
      );
      wrists[i].rotation.z = p.wrist * (p.side === s ? s : -s * 0.32);
      ears[i].rotation.z = -s * (0.05 + p.ears * (s === p.side ? 1 : 0.48));
    }
    jet.scale.y = 0.6 + p.power * 0.55;
    renderer.render(scene, camera);
  }
  return { draw, dispose: () => renderer.dispose() };
}
