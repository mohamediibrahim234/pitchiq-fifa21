// PitchIQ 3D background: a night stadium - pitch, stands with a flickering crowd,
// floodlights and a spinning match ball. Pure three.js, no extra assets.
import * as THREE from "./vendor/three.module.min.js";

export function createStadium(canvas) {
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x030712);
  scene.fog = new THREE.FogExp2(0x030712, 0.0055);

  const camera = new THREE.PerspectiveCamera(48, 1, 0.1, 600);

  // ---------- lights ----------
  scene.add(new THREE.HemisphereLight(0x5b8cff, 0x0b1a0f, 0.55));
  const sun = new THREE.DirectionalLight(0xdfe9ff, 1.4);
  sun.position.set(-40, 80, 30);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -70, right: 70, top: 50, bottom: -50 });
  scene.add(sun);

  // ---------- pitch (canvas texture with stripes + markings) ----------
  const PW = 105, PH = 68;
  const tex = document.createElement("canvas");
  tex.width = 2048; tex.height = 1326;
  const g = tex.getContext("2d");
  const sx = tex.width / PW, sy = tex.height / PH;
  for (let i = 0; i < 14; i++) {
    g.fillStyle = i % 2 ? "#1f7a3a" : "#238a42";
    g.fillRect((i * tex.width) / 14, 0, tex.width / 14 + 1, tex.height);
  }
  g.strokeStyle = "rgba(255,255,255,0.9)";
  g.lineWidth = 6;
  const R = (x, y, w, h) => g.strokeRect(x * sx, y * sy, w * sx, h * sy);
  R(2, 2, PW - 4, PH - 4);
  g.beginPath(); g.moveTo((PW / 2) * sx, 2 * sy); g.lineTo((PW / 2) * sx, (PH - 2) * sy); g.stroke();
  g.beginPath(); g.arc((PW / 2) * sx, (PH / 2) * sy, 9.15 * sx, 0, Math.PI * 2); g.stroke();
  R(2, PH / 2 - 20.16, 16.5, 40.32); R(PW - 18.5, PH / 2 - 20.16, 16.5, 40.32);
  R(2, PH / 2 - 9.16, 5.5, 18.32); R(PW - 7.5, PH / 2 - 9.16, 5.5, 18.32);
  g.fillStyle = "#fff";
  [[PW / 2, PH / 2], [13, PH / 2], [PW - 13, PH / 2]].forEach(([x, y]) => {
    g.beginPath(); g.arc(x * sx, y * sy, 6, 0, Math.PI * 2); g.fill();
  });
  const pitchTex = new THREE.CanvasTexture(tex);
  pitchTex.colorSpace = THREE.SRGBColorSpace;
  pitchTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  const pitch = new THREE.Mesh(
    new THREE.PlaneGeometry(PW, PH),
    new THREE.MeshStandardMaterial({ map: pitchTex, roughness: 0.9 })
  );
  pitch.rotation.x = -Math.PI / 2;
  pitch.receiveShadow = true;
  scene.add(pitch);

  const apron = new THREE.Mesh(
    new THREE.PlaneGeometry(PW + 24, PH + 24),
    new THREE.MeshStandardMaterial({ color: 0x14522a, roughness: 1 })
  );
  apron.rotation.x = -Math.PI / 2;
  apron.position.y = -0.02;
  apron.receiveShadow = true;
  scene.add(apron);

  // ---------- goals ----------
  const postMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3, metalness: 0.2 });
  function goal(x, dir) {
    const grp = new THREE.Group();
    const post = new THREE.CylinderGeometry(0.12, 0.12, 2.44, 10);
    [-3.66, 3.66].forEach((z) => {
      const p = new THREE.Mesh(post, postMat); p.position.set(0, 1.22, z); p.castShadow = true; grp.add(p);
    });
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 7.32, 10), postMat);
    bar.rotation.x = Math.PI / 2; bar.position.y = 2.44; bar.castShadow = true; grp.add(bar);
    const net = new THREE.Mesh(
      new THREE.BoxGeometry(2, 2.44, 7.32),
      new THREE.MeshBasicMaterial({ color: 0xffffff, wireframe: true, transparent: true, opacity: 0.18 })
    );
    net.position.set(dir * 1, 1.22, 0); grp.add(net);
    grp.position.x = x;
    scene.add(grp);
  }
  goal(-PW / 2 + 2, -1);
  goal(PW / 2 - 2, 1);

  // ---------- stands + crowd (instanced) ----------
  const standMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.85 });
  const crowdGeo = new THREE.BoxGeometry(0.55, 0.8, 0.55);
  const crowdMat = new THREE.MeshStandardMaterial({ roughness: 0.8 });
  const palette = [0xef4444, 0xf8fafc, 0x3b82f6, 0xfacc15, 0x22d3ee, 0xa855f7, 0x1f2937, 0xf97316];
  const seats = [];
  const tiers = 9;
  function stand(len, cx, cz, rotY) {
    const grp = new THREE.Group();
    for (let t = 0; t < tiers; t++) {
      const step = new THREE.Mesh(new THREE.BoxGeometry(len, 1.2, 2.2), standMat);
      step.position.set(0, 0.6 + t * 1.25, t * 2.2);
      step.receiveShadow = true;
      grp.add(step);
      for (let s = -len / 2 + 0.8; s < len / 2 - 0.5; s += 1.05) {
        if (Math.random() < 0.12) continue;
        seats.push({ grp, x: s + (Math.random() - 0.5) * 0.2, y: 1.6 + t * 1.25, z: t * 2.2 });
      }
    }
    grp.position.set(cx, 0, cz);
    grp.rotation.y = rotY;
    scene.add(grp);
    return grp;
  }
  const off = 9;
  stand(PW + 10, 0, -(PH / 2 + off), Math.PI);
  stand(PW + 10, 0, PH / 2 + off, 0);
  stand(PH + 4, -(PW / 2 + off), 0, -Math.PI / 2);
  stand(PH + 4, PW / 2 + off, 0, Math.PI / 2);
  // rotate "z" so rows climb away from the pitch
  const crowd = new THREE.InstancedMesh(crowdGeo, crowdMat, seats.length);
  const m = new THREE.Matrix4(), v = new THREE.Vector3(), c = new THREE.Color();
  const basePos = [];
  seats.forEach((s, i) => {
    v.set(s.x, s.y, s.z);
    s.grp.updateMatrixWorld();
    v.applyMatrix4(s.grp.matrixWorld);
    basePos.push(v.clone());
    m.makeTranslation(v.x, v.y, v.z);
    crowd.setMatrixAt(i, m);
    crowd.setColorAt(i, c.setHex(palette[(Math.random() * palette.length) | 0]));
  });
  scene.add(crowd);

  // ---------- floodlights ----------
  const glowTex = (() => {
    const cv = document.createElement("canvas"); cv.width = cv.height = 128;
    const gg = cv.getContext("2d");
    const gr = gg.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, "rgba(255,255,255,1)");
    gr.addColorStop(0.25, "rgba(200,230,255,0.6)");
    gr.addColorStop(1, "rgba(120,170,255,0)");
    gg.fillStyle = gr; gg.fillRect(0, 0, 128, 128);
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.6, roughness: 0.4 });
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([a, b]) => {
    const x = a * (PW / 2 + 22), z = b * (PH / 2 + 22);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.8, 42, 8), poleMat);
    pole.position.set(x, 21, z); scene.add(pole);
    const head = new THREE.Mesh(new THREE.BoxGeometry(6, 3, 1),
      new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xdbeafe, emissiveIntensity: 2.5 }));
    head.position.set(x, 43, z); head.lookAt(0, 0, 0); scene.add(head);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTex, color: 0xcfe3ff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    glow.scale.set(26, 26, 1); glow.position.set(x, 43, z); scene.add(glow);
    const spot = new THREE.SpotLight(0xe0ecff, 900, 220, Math.PI / 7, 0.6, 1.6);
    spot.position.set(x, 43, z); spot.target.position.set(a * 12, 0, b * 8);
    scene.add(spot, spot.target);
  });

  // ---------- match ball ----------
  const ballCv = document.createElement("canvas"); ballCv.width = 512; ballCv.height = 256;
  const bg = ballCv.getContext("2d");
  bg.fillStyle = "#f8fafc"; bg.fillRect(0, 0, 512, 256);
  bg.fillStyle = "#0f172a";
  for (let i = 0; i < 12; i++) {
    const px = (i % 6) * 86 + (i < 6 ? 20 : 63), py = i < 6 ? 70 : 185;
    bg.beginPath();
    for (let k = 0; k < 5; k++) {
      const ang = (k / 5) * Math.PI * 2 - Math.PI / 2;
      bg[k ? "lineTo" : "moveTo"](px + Math.cos(ang) * 26, py + Math.sin(ang) * 22);
    }
    bg.closePath(); bg.fill();
  }
  const ballTex = new THREE.CanvasTexture(ballCv); ballTex.colorSpace = THREE.SRGBColorSpace;
  const ball = new THREE.Mesh(new THREE.SphereGeometry(1.6, 48, 32),
    new THREE.MeshStandardMaterial({ map: ballTex, roughness: 0.35, metalness: 0.05 }));
  ball.castShadow = true;
  scene.add(ball);

  // ---------- floating "stat particles" ----------
  const pCount = 600;
  const pGeo = new THREE.BufferGeometry();
  const pPos = new Float32Array(pCount * 3);
  for (let i = 0; i < pCount; i++) {
    pPos[i * 3] = (Math.random() - 0.5) * 240;
    pPos[i * 3 + 1] = Math.random() * 80 + 5;
    pPos[i * 3 + 2] = (Math.random() - 0.5) * 200;
  }
  pGeo.setAttribute("position", new THREE.BufferAttribute(pPos, 3));
  const particles = new THREE.Points(pGeo, new THREE.PointsMaterial({
    color: 0x67e8f9, size: 0.6, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }));
  scene.add(particles);

  // ---------- interaction ----------
  const mouse = { x: 0, y: 0 };
  window.addEventListener("pointermove", (e) => {
    mouse.x = (e.clientX / window.innerWidth) * 2 - 1;
    mouse.y = (e.clientY / window.innerHeight) * 2 - 1;
  });
  let energy = 0; // bumps when a prediction comes in -> crowd jumps, ball kicks
  let accent = new THREE.Color(0x67e8f9);

  function resize() {
    const w = window.innerWidth, h = window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  window.addEventListener("resize", resize);
  resize();

  const clock = new THREE.Clock();
  function frame() {
    const t = clock.getElapsedTime();
    const speed = reduceMotion ? 0.15 : 1;
    const ang = t * 0.06 * speed + mouse.x * 0.25;
    const radius = 105;
    camera.position.set(Math.cos(ang) * radius, 46 + mouse.y * -8, Math.sin(ang) * radius * 0.78);
    camera.lookAt(0, 0, 0);

    energy *= 0.965;
    const bounce = Math.abs(Math.sin(t * 2.2 * speed)) * (2 + energy * 10);
    ball.position.set(Math.sin(t * 0.5 * speed) * 22, 1.6 + bounce, Math.cos(t * 0.35 * speed) * 12);
    ball.rotation.x += 0.03 * speed + energy * 0.2;
    ball.rotation.z += 0.02 * speed;

    if (!reduceMotion && (Math.floor(t * 30) % 2 === 0)) {
      for (let i = 0; i < basePos.length; i += 1) {
        const p = basePos[i];
        const wave = Math.max(0, Math.sin(t * 3 + p.x * 0.08 + p.z * 0.08));
        const jump = wave * 0.25 + energy * Math.abs(Math.sin(t * 9 + i)) * 1.4;
        m.makeTranslation(p.x, p.y + jump, p.z);
        crowd.setMatrixAt(i, m);
      }
      crowd.instanceMatrix.needsUpdate = true;
    }

    particles.rotation.y = t * 0.01;
    particles.material.color.lerp(accent, 0.03);
    renderer.render(scene, camera);
    requestAnimationFrame(frame);
  }
  frame();

  return {
    celebrate(hex) {
      energy = 1;
      accent = new THREE.Color(hex);
    },
  };
}
