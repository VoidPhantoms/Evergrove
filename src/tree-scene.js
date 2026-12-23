// Evergrove — adaptive cinematic forest scene.
// Drop-in replacement for the existing src/tree-scene.js.
let THREE = null;
const scenes = new Map();
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function graphicsProfile() {
  const narrow = window.matchMedia('(max-width: 760px)').matches;
  const memory = Number(navigator.deviceMemory || 4);
  const cores = Number(navigator.hardwareConcurrency || 4);
  if (memory <= 2 || cores <= 4 || (narrow && memory <= 4)) {
    return { pixelRatio: 1.1, needles: 260, motes: 30, ornaments: 17, fireflies: 7 };
  }
  if (memory <= 4 || narrow) {
    return { pixelRatio: 1.4, needles: 440, motes: 48, ornaments: 23, fireflies: 11 };
  }
  return { pixelRatio: 1.7, needles: 680, motes: 76, ornaments: 29, fireflies: 16 };
}

function seeded(seed) {
  let value = seed >>> 0;
  return () => {
    value = (value * 1664525 + 1013904223) >>> 0;
    return value / 4294967296;
  };
}

function cylinderBetween(T, start, end, radius, material) {
  const direction = new T.Vector3().subVectors(end, start);
  const length = direction.length();
  const mesh = new T.Mesh(new T.CylinderGeometry(radius * 0.16, radius, length, 6), material);
  mesh.position.copy(start).add(end).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), direction.normalize());
  return mesh;
}

function makeGift(T, boxColour, ribbonColour, scale, x, z) {
  const group = new T.Group();
  const boxMaterial = new T.MeshStandardMaterial({ color: boxColour, roughness: 0.43, metalness: 0.12 });
  const ribbonMaterial = new T.MeshStandardMaterial({ color: ribbonColour, roughness: 0.3, metalness: 0.48 });
  const base = new T.Mesh(new T.BoxGeometry(scale, scale * 0.76, scale * 0.84), boxMaterial);
  base.position.y = scale * 0.38;
  group.add(base);

  const lidPivot = new T.Group();
  lidPivot.position.set(0, scale * 0.76, -scale * 0.42);
  const lid = new T.Mesh(new T.BoxGeometry(scale * 1.04, scale * 0.15, scale * 0.88), boxMaterial);
  lid.position.set(0, scale * 0.075, scale * 0.42);
  lidPivot.add(lid);
  group.add(lidPivot);

  const bandV = new T.Mesh(new T.BoxGeometry(scale * 0.13, scale * 0.79, scale * 0.86), ribbonMaterial);
  bandV.position.y = scale * 0.38;
  const bandH = new T.Mesh(new T.BoxGeometry(scale, scale * 0.79, scale * 0.13), ribbonMaterial);
  bandH.position.y = scale * 0.38;
  group.add(bandV, bandH);

  const loopA = new T.Mesh(new T.TorusGeometry(scale * 0.15, scale * 0.035, 6, 14), ribbonMaterial);
  loopA.position.set(-scale * 0.1, scale * 0.86, 0);
  loopA.rotation.set(Math.PI / 2, 0, -0.45);
  const loopB = loopA.clone();
  loopB.position.x = scale * 0.1;
  loopB.rotation.z *= -1;
  group.add(loopA, loopB);

  group.position.set(x, -1.92, z);
  group.rotation.y = Math.atan2(z, x) * 0.2;
  group.userData.lid = lidPivot;
  return group;
}

function buildTree(T, theme, profile, compact) {
  const tree = new T.Group();
  const palette = theme === 'candy'
    ? { dark: 0x205840, mid: 0x367b5b, light: 0x579675, gold: 0xf0c991, accent: 0xd99391, gifts: [0xb76f76, 0xe1c18c, 0x5a907a] }
    : theme === 'starlight'
      ? { dark: 0x173e3b, mid: 0x245e53, light: 0x428271, gold: 0xe8cc84, accent: 0xa8c9d0, gifts: [0x917286, 0xd9bd7c, 0x4c7e7b] }
      : { dark: 0x123d2b, mid: 0x205f40, light: 0x3b8052, gold: 0xe8c87f, accent: 0xc58a79, gifts: [0xb97868, 0xd8b36a, 0x527d62] };

  const bark = new T.MeshStandardMaterial({ color: 0x62462f, roughness: 0.95 });
  const branchMat = new T.MeshStandardMaterial({ color: 0x315b3c, roughness: 0.88 });
  const foliage = [palette.dark, palette.mid, palette.light].map(color =>
    new T.MeshStandardMaterial({ color, roughness: 0.8, metalness: 0.015 })
  );

  const trunk = new T.Mesh(new T.CylinderGeometry(0.14, 0.25, 3.9, 10), bark);
  trunk.position.y = -0.05;
  tree.add(trunk);
  for (let i = 0; i < 7; i++) {
    const a = i * Math.PI * 2 / 7 + 0.17;
    tree.add(cylinderBetween(T, new T.Vector3(0, -1.65, 0), new T.Vector3(Math.cos(a) * 0.72, -1.94, Math.sin(a) * 0.72), 0.11, bark));
  }

  // Irregular branch whorls and twig tips give the crown a layered silhouette.
  const whorls = compact ? 10 : 13;
  const arms = compact ? 7 : 9;
  for (let tier = 0; tier < whorls; tier++) {
    const y = -1.65 + tier * (3.2 / (whorls - 1));
    const n = tier / (whorls - 1);
    const reach = 1.62 * Math.pow(1 - n, 0.82) + 0.1;
    for (let arm = 0; arm < arms; arm++) {
      const angle = arm * Math.PI * 2 / arms + tier * 0.43;
      const root = new T.Vector3(Math.cos(angle) * 0.1, y, Math.sin(angle) * 0.1);
      const tip = new T.Vector3(Math.cos(angle) * reach, y - 0.16 - n * 0.05, Math.sin(angle) * reach);
      tree.add(cylinderBetween(T, root, tip, 0.065 * (1 - n * 0.55), branchMat));
      for (let twig = 0; twig < 3; twig++) {
        const point = root.clone().lerp(tip, 0.4 + twig * 0.19);
        const spread = 0.17 + (1 - twig / 4) * 0.22;
        const side = angle + (twig % 2 ? 1 : -1) * 0.62;
        const end = point.clone().add(new T.Vector3(Math.cos(side) * spread, -0.045, Math.sin(side) * spread));
        tree.add(cylinderBetween(T, point, end, 0.032 * (1 - n * 0.35), branchMat));
      }
    }
  }

  // Instanced tapered foliage details keep the high-detail canopy efficient.
  const random = seeded(90317);
  const needleGeometry = new T.ConeGeometry(0.018, 0.17, 4, 1);
  const needleMeshes = foliage.map(material => new T.InstancedMesh(needleGeometry, material, Math.ceil(profile.needles / 3)));
  const counts = [0, 0, 0];
  const dummy = new T.Object3D();
  for (let i = 0; i < profile.needles; i++) {
    const y = -1.78 + random() * 3.55;
    const t = (y + 1.78) / 3.55;
    const outer = 1.68 * (1 - t) + 0.08;
    const radius = outer * (0.46 + random() * 0.52);
    const angle = random() * Math.PI * 2;
    dummy.position.set(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
    const direction = new T.Vector3(Math.cos(angle) * 0.8, -0.3 + random() * 0.5, Math.sin(angle) * 0.8).normalize();
    dummy.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), direction);
    const scale = 0.62 + random() * 0.78;
    dummy.scale.set(scale, scale, scale);
    dummy.updateMatrix();
    const index = i % 3;
    needleMeshes[index].setMatrixAt(counts[index]++, dummy.matrix);
  }
  needleMeshes.forEach((mesh, index) => {
    mesh.count = counts[index];
    mesh.instanceMatrix.needsUpdate = true;
    tree.add(mesh);
  });

  const ornamentColours = [palette.gold, palette.accent, 0xe8e2cb, 0xb9d8b6];
  const ornaments = [];
  const ornamentGeo = new T.SphereGeometry(0.064, 10, 8);
  for (let i = 0; i < profile.ornaments; i++) {
    const y = -1.43 + (i / profile.ornaments) * 3;
    const radius = 1.46 * (1 - (y + 1.43) / 3.65) + 0.13;
    const angle = i * 2.399;
    const colour = ornamentColours[i % ornamentColours.length];
    const material = new T.MeshStandardMaterial({ color: colour, metalness: 0.5, roughness: 0.23, emissive: colour, emissiveIntensity: 0.16 });
    const orb = new T.Mesh(ornamentGeo, material);
    orb.position.set(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
    ornaments.push(orb);
    tree.add(orb);
  }

  const garlandPoints = [];
  for (let i = 0; i <= 180; i++) {
    const t = i / 180;
    const y = -1.55 + t * 3.43;
    const radius = 1.51 - t * 1.37;
    const angle = t * Math.PI * 9.4;
    garlandPoints.push(new T.Vector3(Math.cos(angle) * radius, y, Math.sin(angle) * radius));
  }
  const garland = new T.Mesh(
    new T.TubeGeometry(new T.CatmullRomCurve3(garlandPoints), 220, 0.012, 4, false),
    new T.MeshStandardMaterial({ color: palette.gold, emissive: 0x9b6c2d, emissiveIntensity: 0.42, metalness: 0.65, roughness: 0.3 })
  );
  tree.add(garland);
  const bulbGeometry = new T.SphereGeometry(0.025, 7, 6);
  const bulbMaterial = new T.MeshBasicMaterial({ color: 0xffe5ab });
  for (let i = 0; i < 32; i++) {
    const point = garlandPoints[Math.floor(i / 32 * (garlandPoints.length - 1))];
    const bulb = new T.Mesh(bulbGeometry, bulbMaterial);
    bulb.position.copy(point);
    tree.add(bulb);
  }

  const starShape = new T.Shape();
  for (let i = 0; i < 10; i++) {
    const radius = i % 2 === 0 ? 0.27 : 0.12;
    const angle = Math.PI / 2 + i * Math.PI / 5;
    const x = Math.cos(angle) * radius;
    const y = Math.sin(angle) * radius;
    if (i === 0) starShape.moveTo(x, y); else starShape.lineTo(x, y);
  }
  starShape.closePath();
  const star = new T.Mesh(
    new T.ExtrudeGeometry(starShape, { depth: 0.1, bevelEnabled: true, bevelSegments: 2, steps: 1, bevelSize: 0.025, bevelThickness: 0.025 }),
    new T.MeshStandardMaterial({ color: palette.gold, emissive: 0xb98b3c, emissiveIntensity: 1.45, metalness: 0.55, roughness: 0.22 })
  );
  star.position.set(0, 2.13, 0);
  tree.add(star);
  const halo = new T.Mesh(new T.TorusGeometry(0.42, 0.008, 5, 64), new T.MeshBasicMaterial({ color: palette.gold, transparent: true, opacity: 0.44 }));
  halo.position.set(0, 2.42, 0);
  halo.rotation.x = Math.PI / 2;
  tree.add(halo);

  const giftColours = palette.gifts.map(colour => [colour, palette.gold]);
  const gifts = [[-1.2, 0.12], [1.17, 0.22], [0.06, -1.2], [-0.35, 1.08]].map((point, index) => {
    const gift = makeGift(T, ...giftColours[index % giftColours.length], 0.37 + (index % 2) * 0.1, point[0], point[1]);
    tree.add(gift);
    return gift;
  });

  return { group: tree, star, ornaments, gifts, palette };
}

export async function mountTree(canvas, { theme = 'evergreen', compact = false } = {}) {
  if (!canvas) return null;
  disposeTree(canvas);
  try {
    if (!THREE) THREE = await import('three');
    const { OrbitControls } = await import('https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/controls/OrbitControls.js');
    const T = THREE;
    const profile = graphicsProfile();
    const renderer = new T.WebGLRenderer({
      canvas, antialias: profile.pixelRatio > 1.2, alpha: true,
      powerPreference: 'high-performance', stencil: false, depth: true
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, profile.pixelRatio));
    renderer.setClearColor(0x000000, 0);
    renderer.outputColorSpace = T.SRGBColorSpace;
    renderer.toneMapping = T.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;

    const scene = new T.Scene();
    scene.fog = new T.FogExp2(0x07140e, compact ? 0.018 : 0.024);
    const camera = new T.PerspectiveCamera(compact ? 36 : 33, 1, 0.1, 100);
    camera.position.set(0, compact ? 1.95 : 1.78, compact ? 9.5 : 8.2);
    const controls = new OrbitControls(camera, canvas);
    controls.enableDamping = true;
    controls.dampingFactor = 0.045;
    controls.enablePan = false;
    controls.enableZoom = false;
    controls.enableRotate = !compact;
    controls.autoRotate = false;
    controls.minPolarAngle = Math.PI * 0.34;
    controls.maxPolarAngle = Math.PI * 0.59;
    controls.rotateSpeed = 0.38;

    scene.add(new T.HemisphereLight(0xb7d9c3, 0x14251a, 1.5));
    const key = new T.DirectionalLight(0xffe8bd, 2.7);
    key.position.set(4.5, 7, 5.5);
    scene.add(key);
    const rim = new T.PointLight(0x6dbd86, 21, 16);
    rim.position.set(-3.5, 2.5, -2.2);
    scene.add(rim);
    const warm = new T.PointLight(0xf1be77, 12, 10);
    warm.position.set(3, -0.3, 3.2);
    scene.add(warm);
    const groundLight = new T.PointLight(0x4d986c, compact ? 9 : 15, 8);
    groundLight.position.set(0, -2.3, 0);
    scene.add(groundLight);

    const ground = new T.Mesh(
      new T.CircleGeometry(2.85, 64),
      new T.MeshBasicMaterial({ color: 0x153c29, transparent: true, opacity: 0.26, side: T.DoubleSide, depthWrite: false })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -2.02;
    scene.add(ground);
    for (let i = 0; i < 3; i++) {
      const ring = new T.Mesh(
        new T.TorusGeometry(1.95 + i * 0.42, 0.009, 5, 100),
        new T.MeshBasicMaterial({ color: i === 1 ? 0xe6c47d : 0x79ad84, transparent: true, opacity: 0.23 - i * 0.045 })
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.y = -1.98 + i * 0.001;
      scene.add(ring);
    }

    // Distant silhouettes create scale without competing with the centre tree.
    const distant = new T.Group();
    const forestMaterial = new T.MeshStandardMaterial({ color: 0x0a2418, roughness: 1 });
    for (let i = 0; i < 10; i++) {
      const angle = i * Math.PI * 2 / 10;
      const radius = 3.65 + (i % 3) * 0.48;
      const silhouette = new T.Group();
      for (let tier = 0; tier < 3; tier++) {
        const cone = new T.Mesh(new T.ConeGeometry(0.47 - tier * 0.1, 1.15, 7), forestMaterial);
        cone.position.y = 0.4 + tier * 0.47;
        silhouette.add(cone);
      }
      silhouette.position.set(Math.cos(angle) * radius, -1.65, Math.sin(angle) * radius - 1.1);
      silhouette.scale.setScalar(0.72 + (i % 4) * 0.11);
      distant.add(silhouette);
    }
    scene.add(distant);

    const model = buildTree(T, theme, profile, compact);
    const tree = model.group;
    tree.position.y = 0.1;
    scene.add(tree);

    // Soft floating forest dust plus individually animated fireflies.
    const random = seeded(4081);
    const positions = new Float32Array(profile.motes * 3);
    const phases = new Float32Array(profile.motes);
    const speeds = new Float32Array(profile.motes);
    for (let i = 0; i < profile.motes; i++) {
      positions[i * 3] = (random() - 0.5) * 7.5;
      positions[i * 3 + 1] = random() * 6.6 - 2.6;
      positions[i * 3 + 2] = (random() - 0.5) * 4.5 - 1.7;
      phases[i] = random() * Math.PI * 2;
      speeds[i] = 0.11 + random() * 0.23;
    }
    const particleGeometry = new T.BufferGeometry();
    particleGeometry.setAttribute('position', new T.BufferAttribute(positions, 3));
    const particleMaterial = new T.PointsMaterial({ color: 0xd8d6a6, size: 0.035, transparent: true, opacity: 0.7, depthWrite: false, sizeAttenuation: true });
    scene.add(new T.Points(particleGeometry, particleMaterial));

    const flyGeometry = new T.SphereGeometry(0.027, 6, 6);
    const flyMaterial = new T.MeshBasicMaterial({ color: 0xe8d18d, transparent: true, opacity: 0.9 });
    const fireflies = new T.InstancedMesh(flyGeometry, flyMaterial, Math.min(profile.fireflies, profile.motes));
    const flyDummy = new T.Object3D();
    for (let i = 0; i < fireflies.count; i++) {
      flyDummy.position.set(positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2]);
      flyDummy.scale.setScalar(0.6 + random() * 0.6);
      flyDummy.updateMatrix();
      fireflies.setMatrixAt(i, flyDummy.matrix);
    }
    scene.add(fireflies);

    let raf = 0;
    let disposed = false;
    let visible = true;
    let pageVisible = !document.hidden;
    let elapsed = 0;
    let lastFrame = 0;
    let pointerX = 0;
    let pointerY = 0;
    let pointerTargetX = 0;
    let pointerTargetY = 0;

    const renderOnce = () => {
      if (disposed) return;
      controls.update();
      renderer.render(scene, camera);
    };
    const resize = () => {
      if (disposed) return;
      const rect = canvas.getBoundingClientRect();
      const width = Math.max(1, Math.floor(rect.width));
      const height = Math.max(1, Math.floor(rect.height));
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderOnce();
    };
    const stop = () => {
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
    };
    const start = () => {
      if (disposed || raf || reducedMotion || !visible || !pageVisible) return;
      const animate = (now) => {
        if (disposed || !visible || !pageVisible) { raf = 0; return; }
        raf = requestAnimationFrame(animate);
        const delta = Math.min(0.045, lastFrame ? (now - lastFrame) / 1000 : 0.016);
        lastFrame = now;
        elapsed += delta;
        pointerX += (pointerTargetX - pointerX) * Math.min(1, delta * 2.6);
        pointerY += (pointerTargetY - pointerY) * Math.min(1, delta * 2.6);
        tree.rotation.y += delta * 0.048 + pointerX * delta * 0.22;
        tree.rotation.x = Math.sin(elapsed * 0.22) * 0.014 + pointerY * 0.08;
        model.star.rotation.y = elapsed * 0.36;
        model.star.rotation.z = Math.sin(elapsed * 0.68) * 0.05;
        model.ornaments.forEach((orb, index) => {
          orb.material.emissiveIntensity = 0.1 + (Math.sin(elapsed * 1.6 + index) * 0.5 + 0.5) * 0.19;
        });
        model.gifts.forEach((gift, index) => {
          gift.position.y = -1.92 + Math.sin(elapsed * 0.72 + index * 1.8) * 0.022;
        });
        const attribute = particleGeometry.getAttribute('position');
        for (let i = 0; i < profile.motes; i++) {
          const j = i * 3;
          attribute.array[j + 1] += delta * speeds[i];
          attribute.array[j] += Math.sin(elapsed * 0.42 + phases[i]) * delta * 0.05;
          if (attribute.array[j + 1] > 4.1) attribute.array[j + 1] = -2.6;
        }
        attribute.needsUpdate = true;
        for (let i = 0; i < fireflies.count; i++) {
          flyDummy.position.set(
            positions[i * 3] + Math.sin(elapsed * 0.7 + phases[i]) * 0.11,
            positions[i * 3 + 1] + Math.cos(elapsed * 0.85 + phases[i]) * 0.16,
            positions[i * 3 + 2] + Math.sin(elapsed * 0.5 + phases[i]) * 0.07
          );
          flyDummy.scale.setScalar(0.45 + (Math.sin(elapsed * 2 + phases[i]) * 0.5 + 0.5) * 0.85);
          flyDummy.updateMatrix();
          fireflies.setMatrixAt(i, flyDummy.matrix);
        }
        fireflies.instanceMatrix.needsUpdate = true;
        controls.update();
        renderer.render(scene, camera);
      };
      raf = requestAnimationFrame(animate);
    };

    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(canvas);
    const intersectionObserver = new IntersectionObserver(entries => {
      visible = Boolean(entries[0] && entries[0].isIntersecting);
      if (visible) { renderOnce(); start(); } else stop();
    }, { threshold: 0.02 });
    intersectionObserver.observe(canvas);
    const onVisibility = () => {
      pageVisible = !document.hidden;
      if (pageVisible) { renderOnce(); start(); } else stop();
    };
    const onPointerMove = event => {
      if (compact || event.pointerType === 'touch' || reducedMotion) return;
      const rect = canvas.getBoundingClientRect();
      pointerTargetX = ((event.clientX - rect.left) / Math.max(1, rect.width) - 0.5) * 0.7;
      pointerTargetY = ((event.clientY - rect.top) / Math.max(1, rect.height) - 0.5) * 0.45;
    };
    canvas.addEventListener('pointermove', onPointerMove, { passive: true });
    document.addEventListener('visibilitychange', onVisibility);
    resize();
    if (reducedMotion) renderOnce(); else start();

    const instance = {
      renderer, scene, camera, controls, resizeObserver, intersectionObserver,
      dispose: () => {
        if (disposed) return;
        disposed = true;
        stop();
        resizeObserver.disconnect();
        intersectionObserver.disconnect();
        canvas.removeEventListener('pointermove', onPointerMove);
        document.removeEventListener('visibilitychange', onVisibility);
        controls.dispose();
        renderer.dispose();
        scene.traverse(object => {
          if (object.geometry) object.geometry.dispose();
          if (object.material) {
            if (Array.isArray(object.material)) object.material.forEach(material => material.dispose());
            else object.material.dispose();
          }
        });
        scenes.delete(canvas);
      }
    };
    scenes.set(canvas, instance);
    canvas.dataset.threeReady = 'true';
    canvas.dataset.graphicsProfile = profile.needles < 300 ? 'low' : profile.needles < 500 ? 'balanced' : 'high';
    return instance;
  } catch (error) {
    console.warn('Evergrove 3D scene unavailable; showing the accessible fallback.', error);
    canvas.dataset.threeReady = 'false';
    return null;
  }
}

export function disposeTree(canvas) {
  const existing = scenes.get(canvas);
  if (existing) existing.dispose();
  if (canvas) {
    delete canvas.dataset.threeReady;
    delete canvas.dataset.graphicsProfile;
  }
}
