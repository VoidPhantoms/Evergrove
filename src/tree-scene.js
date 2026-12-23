let THREE = null;
const scenes = new Map();
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export async function mountTree(canvas, { theme = 'evergreen', compact = false } = {}) {
  if (!canvas) return null;
  disposeTree(canvas);
  try {
    if (!THREE) THREE = await import('https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js');
    const OrbitControlsModule = await import('https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/controls/OrbitControls.js');
    const { OrbitControls } = OrbitControlsModule;
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.7));
    renderer.setClearColor(0x000000, 0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 100);
    camera.position.set(0, 2.2, compact ? 9.7 : 8.6);
    const controls = new OrbitControls(camera, canvas);
    controls.enableDamping = true;
    controls.enablePan = false;
    controls.enableZoom = false;
    controls.autoRotate = !reducedMotion;
    controls.autoRotateSpeed = 0.28;
    controls.minPolarAngle = Math.PI * .33;
    controls.maxPolarAngle = Math.PI * .58;

    scene.add(new THREE.AmbientLight(0xc6e7c5, 1.55));
    const key = new THREE.DirectionalLight(0xffe8ba, 3.2); key.position.set(5, 8, 6); scene.add(key);
    const rim = new THREE.PointLight(0x70c88b, 22, 17); rim.position.set(-4, 3, -2); scene.add(rim);
    const warm = new THREE.PointLight(0xf2bb72, 11, 10); warm.position.set(3, 1.5, 4); scene.add(warm);

    const palette = theme === 'candy'
      ? [0x34775e, 0x448c6b, 0x5a9c79, 0xf1b0a3, 0xf1d49e]
      : theme === 'starlight'
      ? [0x285b48, 0x33765a, 0x3e8965, 0xe5c37f, 0xf0dda9]
      : [0x225c3d, 0x2d7448, 0x388a51, 0xd7b575, 0xb8dca8];
    const tree = new THREE.Group();
    const leafMats = [0,1,2].map((i) => new THREE.MeshStandardMaterial({ color: palette[i], roughness: .76, metalness: .02 }));
    const tierData = [{y:1.65,r:1.15,h:2.1},{y:.75,r:1.45,h:2.35},{y:-.2,r:1.68,h:2.55}];
    tierData.forEach((tier, index) => {
      const geometry = new THREE.ConeGeometry(tier.r, tier.h, 10, 2);
      const mesh = new THREE.Mesh(geometry, leafMats[index]);
      mesh.position.y = tier.y;
      mesh.rotation.y = index * .18;
      tree.add(mesh);
    });
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(.18,.25,.75,9), new THREE.MeshStandardMaterial({ color:0x765139, roughness:.9 }));
    trunk.position.y = -1.65; tree.add(trunk);

    const star = new THREE.Mesh(new THREE.OctahedronGeometry(.25,0), new THREE.MeshStandardMaterial({ color:0xf2d28b, emissive:0xc28d36, emissiveIntensity:1.6, metalness:.45, roughness:.26 }));
    star.position.y = 2.82; tree.add(star);
    const ornaments = [];
    const ornamentColors = [palette[3],palette[4],0xc58f91,0xe5d9b4,0x9fc9b1];
    for (let i=0;i<25;i++) {
      const y = -1.05 + (i%9)*.38;
      const radius = 1.62 - ((y + 1.05) / 3.42) * 1.25;
      const angle = i*2.399;
      const orb = new THREE.Mesh(new THREE.SphereGeometry(.085 + (i%3)*.012,12,10), new THREE.MeshStandardMaterial({ color:ornamentColors[i%ornamentColors.length], metalness:.55, roughness:.24, emissive:ornamentColors[i%ornamentColors.length], emissiveIntensity:.12 }));
      orb.position.set(Math.cos(angle)*radius, y, Math.sin(angle)*radius);
      tree.add(orb); ornaments.push(orb);
    }
    // Fine warm-light garland, kept deliberately subtle.
    const points=[];
    for(let i=0;i<=120;i++){
      const t=i/120, y=-1.2+t*3.55, radius=1.55-t*1.27, angle=t*Math.PI*8.5;
      points.push(new THREE.Vector3(Math.cos(angle)*radius,y,Math.sin(angle)*radius));
    }
    const garland=new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points),180,.012,4,false),new THREE.MeshStandardMaterial({color:0xe7c98d,emissive:0xa56c2f,emissiveIntensity:.52,metalness:.7,roughness:.3}));
    tree.add(garland);
    scene.add(tree);

    // Little wrapped gifts around the roots.
    const giftGroup = new THREE.Group();
    const giftMatColors = theme==='candy' ? [0xd58f8b,0xe0c18c,0x5d9a80] : [0xc28a70,0xd8b66f,0x527c62];
    for(let i=0;i<4;i++){
      const g = new THREE.Group();
      const w=.38+(i%2)*.12;
      const box=new THREE.Mesh(new THREE.BoxGeometry(w,w*.78,w*.82),new THREE.MeshStandardMaterial({color:giftMatColors[i%3],roughness:.45,metalness:.08}));
      const ribbon=new THREE.Mesh(new THREE.BoxGeometry(w*.15,w*.8,w*.85),new THREE.MeshStandardMaterial({color:0xf2dfb8,roughness:.35,metalness:.4}));
      const ribbon2=new THREE.Mesh(new THREE.BoxGeometry(w,w*.8,w*.14),new THREE.MeshStandardMaterial({color:0xf2dfb8,roughness:.35,metalness:.4}));
      g.add(box,ribbon,ribbon2); const a=i*Math.PI*.5+.25; g.position.set(Math.cos(a)*1.45,-2.03,Math.sin(a)*1.15);g.rotation.y=a*.45;giftGroup.add(g);
    }
    scene.add(giftGroup);

    const stars = new THREE.Group();
    for(let i=0;i<55;i++){
      const p = new THREE.Mesh(new THREE.SphereGeometry(.012+(i%4)*.006,5,5),new THREE.MeshBasicMaterial({color:i%5===0?0xe7c98d:0xc6e6c5,transparent:true,opacity:.25+(i%3)*.18}));
      p.position.set((Math.random()-.5)*7,Math.random()*6-2.3,(Math.random()-.5)*3-1.4);stars.add(p);
    }
    scene.add(stars);

    const resize = () => {
      const rect=canvas.getBoundingClientRect();
      const width=Math.max(1,rect.width),height=Math.max(1,rect.height);
      renderer.setSize(width,height,false);camera.aspect=width/height;camera.updateProjectionMatrix();
    };
    const observer=new ResizeObserver(resize);observer.observe(canvas);resize();
    let raf=0,disposed=false;
    const clock=new THREE.Clock();
    const animate=()=>{
      if(disposed)return;
      raf=requestAnimationFrame(animate);
      const t=clock.getElapsedTime();
      star.rotation.y=t*.45;star.rotation.z=Math.sin(t*.6)*.08;
      ornaments.forEach((o,i)=>{o.material.emissiveIntensity=.08+(.12*(Math.sin(t*1.4+i)*.5+.5));});
      stars.rotation.y=t*.008;
      controls.update();renderer.render(scene,camera);
    };
    animate();
    const instance={renderer,scene,camera,controls,observer,raf,dispose:()=>{disposed=true;cancelAnimationFrame(raf);observer.disconnect();controls.dispose();renderer.dispose();scene.traverse(o=>{if(o.geometry)o.geometry.dispose();if(o.material){if(Array.isArray(o.material))o.material.forEach(m=>m.dispose());else o.material.dispose();}});}};
    scenes.set(canvas,instance);
    canvas.dataset.threeReady='true';
    return instance;
  } catch (err) {
    console.warn('3D tree unavailable; showing the illustrated fallback.', err);
    canvas.dataset.threeReady='false';
    return null;
  }
}
export function disposeTree(canvas){const existing=scenes.get(canvas);if(existing){existing.dispose();scenes.delete(canvas);}if(canvas)delete canvas.dataset.threeReady;}
