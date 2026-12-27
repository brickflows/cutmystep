import { useEffect, useRef } from 'preact/hooks';
import {
  AmbientLight, Box3, BufferAttribute, BufferGeometry, DirectionalLight, LineBasicMaterial, LineSegments,
  Mesh, MeshLambertMaterial, PerspectiveCamera, Scene, Sphere, Vector3, WebGLRenderer,
} from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { Scan } from '../lib/scan/types';

interface Props {
  scan: Scan;
  selected: number | null;
  onSelect: (finding: number) => void;
}

/** The part in 3D, with a numbered marker on each finding. */
export default function Viewer({ scan, selected, onSelect }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const marks = scan.report.findings.flatMap((f, finding) => f.at.map((at) => ({ finding, at })));

  useEffect(() => {
    const host = box.current!;
    const { positions, index, lines } = scan.drawing;
    let renderer: WebGLRenderer;
    try {
      renderer = new WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      // No WebGL here. The list of findings still works without the picture.
      host.classList.add('blank');
      return;
    }
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    host.prepend(renderer.domElement);

    const scene = new Scene();
    const isFlat = index.length === 0;
    const edges = new BufferGeometry().setAttribute('position', new BufferAttribute(lines, 3));
    const edgeInk = new LineBasicMaterial({ color: 0x0b4f7a });
    scene.add(new LineSegments(edges, edgeInk));
    const solid = new BufferGeometry().setAttribute('position', new BufferAttribute(positions, 3));
    solid.setIndex(new BufferAttribute(index, 1));
    const paint = new MeshLambertMaterial({ color: 0xd3e9f7, flatShading: true, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
    scene.add(new Mesh(solid, paint));
    const sun = new DirectionalLight(0xffffff, 1.5);
    scene.add(new AmbientLight(0xeef6ff, 2.3), sun);

    // Framed on its edges, or on the whole surface when it has none (a smooth mesh from an STL).
    const outline = (lines.length ? edges : solid).getAttribute('position') as BufferAttribute;
    const sphere = new Box3().setFromBufferAttribute(outline).getBoundingSphere(new Sphere());
    const r = sphere.radius || 1;
    const camera = new PerspectiveCamera(30, 1, r / 50, r * 50);
    camera.up.set(0, 0, 1);
    const direction = isFlat ? new Vector3(0, -0.0001, 1) : new Vector3(-0.55, -1, 0.95).normalize();
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.copy(sphere.center);
    controls.enableRotate = !isFlat;
    controls.minDistance = r / 4;
    controls.maxDistance = r * 15;

    const buttons = [...host.querySelectorAll<HTMLElement>('.mark')];
    const point = new Vector3();
    const draw = () => {
      sun.position.copy(camera.position).add(new Vector3(r, 0, r * 2));
      renderer.render(scene, camera);
      marks.forEach((m, i) => {
        point.set(...m.at).project(camera);
        const x = ((point.x + 1) / 2) * host.clientWidth;
        const y = ((1 - point.y) / 2) * host.clientHeight;
        buttons[i]!.style.transform = `translate(${x}px, ${y}px) translate(-50%, calc(-100% - 10px))`;
      });
    };
    let placed = false;
    const fit = new ResizeObserver(() => {
      const [w, h] = [host.clientWidth, host.clientHeight];
      if (!w || !h) return;
      renderer.setSize(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      if (!placed) {
        const narrow = Math.min(1, camera.aspect);
        camera.position.copy(sphere.center).addScaledVector(direction, (r * 1.02) / Math.sin(Math.PI / 12) / narrow);
        placed = true;
      }
      controls.update();
      draw();
    });
    fit.observe(host);
    controls.addEventListener('change', draw);

    return () => {
      fit.disconnect();
      controls.dispose();
      for (const x of [edges, edgeInk, solid, paint, renderer]) x.dispose();
      renderer.domElement.remove();
    };
  }, [scan]);

  return (
    <div class="viewer" ref={box}>
      {marks.map((m, i) => (
        // The list beside the picture does the same job for keyboards and screen readers.
        <button
          key={i} type="button" tabIndex={-1} aria-hidden="true"
          class={`mark${selected === m.finding ? ' on' : ''}`} onClick={() => onSelect(m.finding)}
        >
          {m.finding + 1}
        </button>
      ))}
    </div>
  );
}
