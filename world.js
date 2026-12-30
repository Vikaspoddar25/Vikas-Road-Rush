import * as T from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { traffic, bend } from "./race.js";
const paint = ["#ff5906", "#01c6fc", "#923fff"];
let blur,
  renderer,
  loop,
  snapshot,
  scene,
  camera,
  driver,
  frames = 0,
  scale = 1,
  last,
  stamp,
  quality,
  track;
function texture(w, h, draw) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  draw(c.getContext("2d"), w, h);
  const map = new T.CanvasTexture(c);
  map.colorSpace = T.SRGBColorSpace;
  map.wrapS = map.wrapT = T.RepeatWrapping;
  return map;
}
function mesh(group, geometry, material, x = 0, y = 0, z = 0) {
  const m = new T.Mesh(geometry, material);
  m.position.set(x, y, z);
  group.add(m);
  return m;
}
const basic = (color) => new T.MeshBasicMaterial({ color });
const metal = (color, metalness = 0.15, roughness = 0.45) =>
  new T.MeshStandardMaterial({ color, metalness, roughness });
function box(g, m, x, y, z, w, h, d, r = 0) {
  return mesh(
    g,
    r
      ? new RoundedBoxGeometry(w, h, d, 2, r)
      : new T.BoxGeometry(w, h, d, 1, 1, Math.ceil(d / 5)),
    m,
    x,
    y,
    z,
  );
}
function batch(g) {
  const groups = new Map();
  for (const o of [...g.children]) {
    if (!o.isMesh || o.name) continue;
    o.updateMatrix();
    const geom = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry;
    geom.applyMatrix4(o.matrix);
    if (!groups.has(o.material)) groups.set(o.material, []);
    groups.get(o.material).push(geom);
    g.remove(o);
  }
  for (const [mat, geos] of groups) mesh(g, mergeGeometries(geos), mat);
  return g;
}
function vehicle(color, model, detail) {
  const g = new T.Group(),
    body = metal(color, 0.52, 0.23),
    glass = metal(0x101624, 0.75, 0.13),
    trim = metal(0x111115),
    red = basic(0xff1020),
    silver = metal(0xbac0cc, 0.72),
    rubber = basic(0x0c0b0d);
  box(g, trim, 0, 0.23, 0, 2.04, 0.22, 4.42, 0.08);
  box(g, body, 0, 0.55, 0, 2.13, 0.61, 4.46, 0.19);
  box(g, glass, 0, 0.91, 0.05, 1.77, 0.65, 2.55, 0.3).rotation.x = -0.03;
  box(g, body, 0, 1.2, 0.12, 1.42, 0.09, 1.46, 0.044);
  box(g, glass, 0, 1, 1.12, 1.45, 0.12, 1.25, 0.05).rotation.x = 0.36;
  box(g, body, 0, 0.83, 1.83, 2.05, 0.12, 0.81, 0.05);
  box(g, trim, 0, 0.56, 2.19, 1.96, 0.5, 0.14, 0.065);
  box(g, glass, 0, 0.37, 2.25, 1.34, 0.25, 0.09, 0.04);
  box(g, red, 0, 0.73, 2.267, 1.88, 0.021, 0.018);
  for (const s of [-1, 1]) {
    box(g, body, s * 0.88, 0.79, 1.14, 0.41, 0.34, 1.94, 0.14);
    box(g, body, s * 0.79, 1, 1.07, 0.145, 0.14, 1.46, 0.065).rotation.x = 0.35;
    box(g, red, s * 0.663, 0.696, 2.28, 0.62, 0.052, 0.04).rotation.z =
      s * 0.082;
    box(g, red, s * 0.83, 0.63, 2.279, 0.31, 0.041, 0.042).rotation.z =
      s * 0.082;
    box(g, trim, s * 1.07, 0.92, -0.67, 0.23, 0.125, 0.22, 0.06);
    for (const z of [-1.42, 1.44]) {
      mesh(
        g,
        new T.CylinderGeometry(0.365, 0.365, 0.34, 20),
        rubber,
        s * 0.91,
        0.37,
        z,
      ).rotation.z = Math.PI / 2;
      mesh(
        g,
        new T.CylinderGeometry(0.245, 0.245, 0.35, 16),
        silver,
        s * 0.91,
        0.37,
        z,
      ).rotation.z = Math.PI / 2;
    }
    if (detail) {
      for (const x of [0.62, 0.83]) {
        for (const [rad, mat, z] of [
          [0.095, silver, 2.267],
          [0.074, rubber, 2.28],
        ])
          mesh(
            g,
            new T.CylinderGeometry(rad, rad, 0.12, 20),
            mat,
            x * s,
            0.36,
            z,
          ).rotation.x = Math.PI / 2;
      }
      for (let i = 0; i < 4; i++)
        box(g, trim, s * (0.14 + i * 0.112), 0.22, 2.18, 0.035, 0.22, 0.38);
      const flame = mesh(
        g,
        new T.ConeGeometry(0.15, 1.6, 12),
        new T.MeshBasicMaterial({
          color: 0x69edff,
          transparent: true,
          opacity: 0.8,
          blending: T.AdditiveBlending,
        }),
        s * 0.735,
        0.36,
        3.1,
      );
      flame.rotation.x = Math.PI / 2;
      flame.name = "boost";
      flame.visible = false;
    }
    if (model === 1) box(g, trim, s * 0.71, 1, 1.95, 0.07, 0.38, 0.19);
  }
  if (model === 1) box(g, trim, 0, 1.19, 1.96, 2.23, 0.07, 0.42, 0.03);
  if (model === 2) box(g, silver, 0, 0.94, 2.07, 2.06, 0.053, 0.23);
  if (detail) {
    const logo = box(g, silver, 0, 0.61, 2.29, 0.088, 0.088, 0.02);
    logo.rotation.z = Math.PI / 4;
    box(g, trim, 0, 0.43, 2.303, 0.51, 0.17, 0.03);
  }
  const shadow = mesh(
    g,
    new T.PlaneGeometry(3.2, 6),
    new T.MeshBasicMaterial({
      transparent: true,
      map: texture(64, 64, (c) => {
        const a = c.createRadialGradient(32, 32, 10, 32, 32, 32);
        a.addColorStop(0, "#000e");
        a.addColorStop(1, "#0000");
        c.fillStyle = a;
        c.fillRect(0, 0, 64, 64);
      }),
      depthWrite: false,
    }),
    0,
    0.015,
    0,
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.name = "shadow";
  return batch(g);
}
// Keep the chase car and the HUD crisp while scenery smears away from the vanishing point.
function speedBlur() {
  const target = new T.WebGLRenderTarget(1, 1, { type: T.UnsignedByteType });
  const screen = new T.Scene(),
    lens = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const shader = new T.ShaderMaterial({
    uniforms: { frame: { value: target.texture }, amount: { value: 0 } },
    vertexShader: `varying vec2 st;
 void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader: `uniform sampler2D frame;
 uniform float amount;
 varying vec2 st;
 void main(){
 vec2 ray=st-vec2(.5,.59);
 float edge=smoothstep(.13,.45,abs(ray.x));
 vec2 stepUV=ray*amount*edge;
 vec4 color=vec4(0.);
 for(int j=0;j<6;j++) color+=texture2D(frame,st-stepUV*float(j));
 gl_FragColor=color/6.;
 #include <colorspace_fragment>
 }`,
  });
  const quad = mesh(screen, new T.PlaneGeometry(2, 2), shader);
  return {
    draw(amount) {
      target.setSize(renderer.domElement.width, renderer.domElement.height);
      shader.uniforms.amount.value = amount;
      renderer.setRenderTarget(target);
      renderer.render(scene, camera);
      renderer.setRenderTarget(null);
      renderer.render(screen, lens);
    },
    dispose() {
      target.dispose();
      shader.dispose();
      quad.geometry.dispose();
    },
  };
}
function init(r, cfg) {
  renderer ??= new T.WebGLRenderer({
    antialias: true,
    powerPreference: "high-performance",
  });
  document.getElementById("world").append(renderer.domElement);
  scene = new T.Scene();
  camera = new T.PerspectiveCamera(60, 1, 0.1, 610);
  track = r.track;
  quality = cfg.quality;
  const night = track === 1,
    desert = track === 2,
    horizon = [0xff995d, 0x673d86, 0xffdeb5][track];
  scene.fog = new T.FogExp2(horizon, night ? 0.008 : 0.005);
  const sky = texture(1024, 512, (c, w, h) => {
    const grad = c.createLinearGradient(0, 0, 0, h);
    for (const [pos, col] of [
      [0, "#0b1129"],
      [0.32, night ? "#111031" : desert ? "#4094cf" : "#56476a"],
      [0.46, night ? "#402760" : desert ? "#a7daf6" : "#ff7550"],
      [0.51, "#" + horizon.toString(16)],
      [0.57, "#323141"],
      [1, "#101015"],
    ])
      grad.addColorStop(pos, col);
    c.fillStyle = grad;
    c.fillRect(0, 0, w, h);
    c.fillStyle = night ? "#bdfbff" : "#ffefad";
    c.shadowBlur = 42;
    c.shadowColor = c.fillStyle;
    c.beginPath();
    c.arc(235, 227, 14, 0, 7);
    c.fill();
  });
  sky.mapping = T.EquirectangularReflectionMapping;
  scene.background = sky;
  scene.environment = sky;
  scene.environmentIntensity = 1.7;
  scene.add(new T.HemisphereLight(night ? 0xa5b6ff : 0xfff5ed, 0x816980, 1.7));
  const sun = new T.DirectionalLight(night ? 0x889aff : 0xffdfc1, 2.55);
  sun.position.set(6, 8, -9);
  scene.add(sun);
  const asphalt = texture(512, 1024, (c, w, h) => {
    c.fillStyle = night ? "#101029" : "#353641";
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 50000; i++) {
      c.fillStyle = Math.random() < 0.5 ? "#0002" : "#fff1";
      c.fillRect(Math.random() * w, Math.random() * h, 1, Math.random() * 6);
    }
    for (const x of [14, 135, 256, 377, 498]) {
      c.fillStyle = x === 14 || x === 498 ? "#ffbd42" : "#fff";
      c.fillRect(x - 2, 0, 4, x === 14 || x === 498 ? h : 310);
      if (x > 14 && x < 498) c.fillRect(x - 2, 512, 4, 310);
    }
  });
  asphalt.repeat.y = 20;
  asphalt.anisotropy = 4;
  const road = mesh(
    scene,
    new T.PlaneGeometry(17, 400, 1, 120),
    new T.MeshStandardMaterial({
      map: asphalt,
      roughness: desert ? 0.82 : 0.33,
      metalness: 0.28,
    }),
    0,
    0,
    -170,
  );
  road.rotation.x = -Math.PI / 2;
  const block = new T.Group(),
    rail = metal(0x686375),
    dark = metal(0x242634),
    lamp = basic(night ? 0xff41bc : 0xffe8ac),
    aqua = basic(0x29ecff),
    rock = metal(desert ? 0xc06e43 : 0x413645),
    green = metal(0x142823);
  const windows = texture(128, 256, (c, w, h) => {
    c.fillStyle = "#191d35";
    c.fillRect(0, 0, w, h);
    for (let x = 3; x < w; x += 9)
      for (let y = 0; y < h; y += 10)
        if (Math.random() > 0.45) {
          c.fillStyle =
            Math.random() > 0.6 ? "#fff0b4" : night ? "#569fff" : "#8c7794";
          c.fillRect(x, y, 5, 5);
        }
  });
  const building = new T.MeshBasicMaterial({ map: windows });
  for (const s of [-1, 1]) {
    box(block, rail, 8.65 * s, 0.63, -48, 0.34, 0.47, 96);
    box(
      block,
      night ? (s === 1 ? aqua : lamp) : rail,
      8.65 * s,
      0.9,
      -48,
      0.32,
      0.08,
      96,
    );
    box(block, rock, 45 * s, -1, -48, 74, 1, 96);
    for (let i = 0; i < 24; i++)
      box(block, dark, s * 8.68, 0.34, -i * 4, 0.21, 0.68, 0.22);
    for (let i = 0; i < 4; i++) {
      const z = -i * 24;
      box(block, dark, 9 * s, 4, z, 0.13, 8, 0.15);
      box(block, dark, 7.95 * s, 8, z, 2.25, 0.15, 0.27);
      box(block, lamp, 7 * s, 7.9, z, 0.83, 0.085, 0.29);
      if (!desert) {
        const h = 12 + Math.random() * 50;
        box(
          block,
          building,
          s * (night ? 23 : 54) + s * Math.random() * 18,
          h / 2,
          z,
          12,
          h,
          15,
        );
        if (night)
          box(block, s === 1 ? aqua : lamp, s * 16, h / 2, z, 0.25, h, 0.3);
      }
      if (track === 0) {
        mesh(
          block,
          new T.CylinderGeometry(0.19, 0.39, 12, 7),
          dark,
          s * 13,
          5,
          z,
        );
        for (let j = 0; j < 9; j++) {
          const a = j * 0.7;
          const leaf = mesh(
            block,
            new T.SphereGeometry(1, 6, 4),
            green,
            s * 13 + Math.sin(a) * 2,
            11,
            z + Math.cos(a) * 2,
          );
          leaf.scale.set(0.72, 0.18, 3);
          leaf.rotation.order = "YXZ";
          leaf.rotation.y = a;
          leaf.rotation.x = 0.28;
        }
      }
      mesh(
        block,
        new T.ConeGeometry(46, 22 + Math.random() * 58, 7),
        rock,
        (desert ? 53 : 100) * s,
        7,
        z,
      );
    }
  }
  batch(block);
  // Displace every road and scenery vertex by the same world-space centreline.
  const phase = { value: 0 };
  for (const o of [road, ...block.children]) {
    o.material.onBeforeCompile = (shader) => {
      shader.uniforms.roadPhase = phase;
      shader.vertexShader =
        "uniform float roadPhase;\n" +
        shader.vertexShader.replace(
          "#include <project_vertex>",
          `
        float roadZ=(modelMatrix*vec4(transformed,1.)).z;
        transformed.x+=18.*(sin(roadPhase-roadZ*.014)-sin(roadPhase));
        #include <project_vertex>
      `,
        );
    };
  }
  const rounds = Array.from({ length: 20 }, () => {
    const bolt = box(scene, basic(0x54ffff), 0, 0, 0, 0.14, 0.14, 2.5);
    const burst = mesh(
      scene,
      new T.IcosahedronGeometry(1, 1),
      new T.MeshBasicMaterial({
        color: 0xffab26,
        wireframe: true,
        transparent: true,
      }),
    );
    return { bolt, burst };
  });
  const segments = Array.from({ length: 5 }, () => {
    const o = block.clone();
    scene.add(o);
    return o;
  });
  const cars = new Map(),
    trafficModels = [0xd5d6e0, 0x235ade, 0xb91d39, 0x43424c].map((c) =>
      vehicle(c, 0, false),
    );
  const fleet = trafficModels.flatMap((c) =>
    Array.from({ length: 4 }, () => {
      const o = c.clone();
      scene.add(o);
      return o;
    }),
  );
  const flash = new T.PointLight(0xff1800, 8, 5);
  scene.add(flash);
  const lines = [];
  for (let i = 0; i < 650; i++) {
    const x = Math.random() * 30 - 15,
      y = Math.random() * 14,
      z = -Math.random() * 42 + 9;
    lines.push(x, y, z, x, y + (night ? 0.55 : 0), z - (night ? 0.3 : 4));
  }
  const streaks = new T.LineSegments(
    new T.BufferGeometry().setAttribute(
      "position",
      new T.Float32BufferAttribute(lines, 3),
    ),
    new T.LineBasicMaterial({
      transparent: true,
      opacity: 0.2,
      color: 0xbdefff,
    }),
  );
  scene.add(streaks);
  const finish = new T.Group();
  for (let i = 0; i < 20; i++)
    for (let j = 0; j < 2; j++)
      box(
        finish,
        (i + j) % 2 ? rubberMat : lamp,
        -8.075 + i * 0.85,
        5.5 + j * 0.85,
        0,
        0.85,
        0.85,
        0.25,
      );
  for (const x of [-8.4, 8.4]) box(finish, rail, x, 3, 0, 0.16, 6, 0.16);
  scene.add(batch(finish));
  scale =
    quality === "Low"
      ? 0.6
      : quality === "High"
        ? Math.min(devicePixelRatio, 1.75)
        : 1;
  let prev = performance.now(),
    viewX = driver.x,
    distance = driver.d,
    begin = prev;
  function frame(now) {
    const dt = Math.min(0.1, (now - prev) / 1000);
    prev = now;
    if (++frames >= 40) {
      const fps = (frames * 1000) / (now - begin);
      if (quality === "Auto")
        scale = Math.min(
          1.3,
          Math.max(0.5, scale + (fps < 50 ? -0.14 : fps > 58 ? 0.06 : 0)),
        );
      begin = now;
      frames = 0;
    }
    if (
      last !== scale ||
      camera.aspect !== innerWidth / innerHeight ||
      renderer.domElement.clientWidth !== innerWidth
    ) {
      renderer.setPixelRatio(scale);
      renderer.setSize(innerWidth, innerHeight);
      camera.aspect = innerWidth / innerHeight;
      last = scale;
    }
    const k = 1 - Math.exp(-dt * 15),
      ahead = Math.min(0.18, (now - stamp) / 1000);
    const t = Math.max(0, snapshot.time + ahead);
    distance += (driver.d + driver.v * ahead - distance) * k;
    viewX += (driver.x - viewX) * k;
    phase.value = distance * 0.014 + track * 2;
    const shift = (d) => 18 * (bend(d, track) - bend(distance, track));
    const angle = (d) => -Math.atan(0.252 * Math.cos(d * 0.014 + track * 2));
    rounds.forEach(({ bolt, burst }, i) => {
      const shot = snapshot.shots?.[i],
        b = snapshot.bursts?.[i];
      bolt.visible = !!shot;
      burst.visible = !!b;
      if (shot) {
        const d = shot.d + ahead * (shot.rocket ? 146 : 198);
        bolt.position.set(shot.x + shift(d), 0.87, distance - d);
        bolt.rotation.y = angle(d);
        bolt.material.color.set(shot.rocket ? 0xff6011 : 0x45ffff);
        bolt.scale.setScalar(shot.rocket ? 1.7 : 1);
      }
      if (b) {
        burst.position.set(b.x + shift(b.d), 0.8, distance - b.d);
        burst.scale.setScalar(Math.max(0.2, 2.4 - 5 * (b.end - t)));
        burst.material.opacity = Math.max(0, (b.end - t) * 2.6);
      }
    });
    asphalt.offset.y = distance / 20;
    segments.forEach((g, i) => (g.position.z = (distance % 96) + 12 - i * 96));
    finish.position.set(shift(2800), 0, distance - 2800);
    cars.forEach((o) => (o.visible = false));
    for (const p of snapshot.players) {
      let o = cars.get(p.id);
      if (!o) {
        o = vehicle(paint[p.car], p.car, true);
        scene.add(o);
        cars.set(p.id, o);
      }
      o.visible = true;
      if (p === driver) {
        o.position.set(viewX, 0, 0);
        o.rotation.y = angle(distance) + (viewX - p.x) * 0.12;
      } else {
        o.position.x = p.x + shift(p.d + p.v * ahead);
        o.rotation.y = angle(p.d);
        o.position.z = distance - p.d - p.v * ahead;
      }
      for (const child of o.children)
        if (child.name === "boost") {
          child.visible = p.boost;
          child.scale.y = 0.7 + Math.random() * 0.6;
        }
    }
    let used = 0;
    for (const c of traffic(t)) {
      const z = distance - c.d;
      if (snapshot.cleared?.includes(c.id)) continue;
      if (z > 12 || z < -220 || used >= fleet.length) continue;
      const o = fleet[used++];
      o.visible = true;
      o.position.set(c.x + shift(c.d), 0, z);
      o.rotation.y = angle(c.d);
    }
    while (used < fleet.length) fleet[used++].visible = false;
    flash.position.set(viewX, 0.72, 2.55);
    flash.color.set(driver.boost ? 0x00daff : 0xff2200);
    streaks.visible = !cfg.reduced && (night || driver.boost);
    streaks.position.y = night ? -((t * 14) % 4) : 0;
    streaks.position.z = (t * 45) % 5;
    const shake = !cfg.reduced && driver.hit > t ? Math.sin(t * 70) * 0.09 : 0;
    camera.position.set(
      viewX * 0.93 + shift(distance - 7) + shake,
      3.05 + shake,
      camera.aspect < 0.8 ? 8.4 : 7,
    );
    camera.fov +=
      ((cfg.reduced ? 62 : 56 + driver.v * 0.095 + (driver.boost ? 9 : 0)) -
        camera.fov) *
      k;
    camera.lookAt(viewX * 0.84 + shift(distance + 10), 1.05, -10);
    camera.updateProjectionMatrix();
    if (!cfg.reduced && quality !== "Low" && scale >= 0.8 && driver.v > 50) {
      blur ??= speedBlur();
      blur.draw((driver.v - 50) * 0.00017 + (driver.boost ? 0.009 : 0));
    } else renderer.render(scene, camera);
    loop = requestAnimationFrame(frame);
  }
  frame(prev);
}
const rubberMat = basic(0x101017);
export function render(r, p, cfg) {
  snapshot = r;
  driver = p;
  stamp = performance.now();
  if (!loop) init(r, cfg);
}
export function stop() {
  if (!loop) return;
  cancelAnimationFrame(loop);
  loop = null;
  blur?.dispose();
  blur = null;
  scene.background.dispose();
  scene.traverse((o) => {
    o.geometry?.dispose();
    o.material?.map?.dispose();
    o.material?.dispose();
  });
}
