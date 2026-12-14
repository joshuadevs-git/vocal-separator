import { useEffect, useRef } from 'react';
import * as THREE from 'three';

const orbVertex = /* glsl */ `
    varying vec3 vNormal;
    varying vec3 vViewDir;
    void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vViewDir = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
    }
`;

const orbFragment = /* glsl */ `
    varying vec3 vNormal;
    varying vec3 vViewDir;
    uniform float uTime;
    uniform float uPower;
    uniform float uAlpha;
    uniform vec3 uBase;
    void main() {
        float fres = pow(1.0 - max(dot(normalize(vNormal), normalize(vViewDir)), 0.0), uPower);
        float shift = 0.5 + 0.5 * sin(vNormal.y * 2.0 + vNormal.x * 1.5 + uTime * 0.6);
        vec3 purple = vec3(0.55, 0.30, 1.00);
        vec3 blue = vec3(0.16, 0.45, 1.00);
        vec3 rim = mix(blue, purple, shift);
        vec3 col = uBase + rim * fres * 1.8;
        gl_FragColor = vec4(col, clamp(uAlpha + fres, 0.0, 1.0));
    }
`;

const ribbonVertex = /* glsl */ `
    varying vec2 vUv;
    void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
`;

const ribbonFragment = /* glsl */ `
    varying vec2 vUv;
    uniform float uTime;
    uniform float uSpeed;
    uniform float uPhase;
    uniform float uWaves;
    uniform vec3 uColor;
    void main() {
        float a = 0.5 + 0.5 * sin(vUv.x * 6.2831853 * uWaves + uTime * uSpeed + uPhase);
        a = pow(a, 4.0);
        gl_FragColor = vec4(uColor * (0.5 + a * 1.8), a * 0.9 + 0.04);
    }
`;

const ribbons = [
    { radius: 1.95, tube: 0.045, color: 0x3b6bff, rot: [1.15, 0.2, 0.3], spin: [0.0, 0.0, 0.16], speed: 1.4, waves: 1 },
    { radius: 2.2, tube: 0.03, color: 0x8b5cf6, rot: [1.4, -0.35, 0.9], spin: [0.0, 0.0, -0.12], speed: -1.1, waves: 1 },
    { radius: 1.7, tube: 0.06, color: 0x2f8bff, rot: [0.7, 0.6, 0.0], spin: [0.05, 0.0, 0.2], speed: 1.8, waves: 2 },
    { radius: 2.45, tube: 0.02, color: 0xd946ef, rot: [1.0, 0.9, 1.6], spin: [0.0, 0.08, -0.1], speed: 0.9, waves: 1 },
    { radius: 1.55, tube: 0.025, color: 0x6d5bff, rot: [1.9, 0.1, 0.5], spin: [0.0, 0.0, 0.26], speed: -1.6, waves: 2 },
];

export default function OrbScene({ className = '' }: { className?: string }) {
    const mountRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const mount = mountRef.current;
        if (!mount) return;

        const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

        let renderer: THREE.WebGLRenderer;
        try {
            renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
        } catch {
            return; // WebGL not available: the page still works without the scene
        }

        renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        renderer.setClearColor(0x000000, 0);
        mount.appendChild(renderer.domElement);
        renderer.domElement.style.display = 'block';

        const scene = new THREE.Scene();
        const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
        camera.position.set(0, 0, 7);

        const uniforms = { uTime: { value: 0 } };
        const group = new THREE.Group();
        scene.add(group);

        // Core orb
        const orb = new THREE.Mesh(
            new THREE.SphereGeometry(1.25, 64, 64),
            new THREE.ShaderMaterial({
                vertexShader: orbVertex,
                fragmentShader: orbFragment,
                uniforms: {
                    uTime: uniforms.uTime,
                    uPower: { value: 2.4 },
                    uAlpha: { value: 1.0 },
                    uBase: { value: new THREE.Color(0x05040f) },
                },
                transparent: true,
            })
        );
        group.add(orb);

        // Soft halo around the orb
        const halo = new THREE.Mesh(
            new THREE.SphereGeometry(1.55, 48, 48),
            new THREE.ShaderMaterial({
                vertexShader: orbVertex,
                fragmentShader: orbFragment,
                uniforms: {
                    uTime: uniforms.uTime,
                    uPower: { value: 3.5 },
                    uAlpha: { value: 0.0 },
                    uBase: { value: new THREE.Color(0x000000) },
                },
                transparent: true,
                blending: THREE.AdditiveBlending,
                depthWrite: false,
            })
        );
        group.add(halo);

        // Glowing ribbons orbiting the sphere
        const ribbonMeshes = ribbons.map((r, i) => {
            const mesh = new THREE.Mesh(
                new THREE.TorusGeometry(r.radius, r.tube, 24, 240),
                new THREE.ShaderMaterial({
                    vertexShader: ribbonVertex,
                    fragmentShader: ribbonFragment,
                    uniforms: {
                        uTime: uniforms.uTime,
                        uSpeed: { value: r.speed },
                        uPhase: { value: i * 1.7 },
                        uWaves: { value: r.waves },
                        uColor: { value: new THREE.Color(r.color) },
                    },
                    transparent: true,
                    blending: THREE.AdditiveBlending,
                    depthWrite: false,
                    side: THREE.DoubleSide,
                })
            );
            mesh.rotation.set(r.rot[0], r.rot[1], r.rot[2]);
            group.add(mesh);
            return { mesh, spin: r.spin };
        });

        // Star particles
        const count = 500;
        const positions = new Float32Array(count * 3);
        for (let i = 0; i < count; i++) {
            const radius = 3.2 + Math.random() * 4;
            const theta = Math.random() * Math.PI * 2;
            const phi = Math.acos(2 * Math.random() - 1);
            positions[i * 3] = radius * Math.sin(phi) * Math.cos(theta);
            positions[i * 3 + 1] = radius * Math.sin(phi) * Math.sin(theta);
            positions[i * 3 + 2] = radius * Math.cos(phi);
        }
        const starGeo = new THREE.BufferGeometry();
        starGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        const stars = new THREE.Points(
            starGeo,
            new THREE.PointsMaterial({
                color: 0xa78bfa,
                size: 0.03,
                transparent: true,
                opacity: 0.8,
                blending: THREE.AdditiveBlending,
                depthWrite: false,
            })
        );
        scene.add(stars);

        // Sizing
        const resize = () => {
            const { clientWidth: w, clientHeight: h } = mount;
            if (!w || !h) return;
            renderer.setSize(w, h, false);
            renderer.domElement.style.width = '100%';
            renderer.domElement.style.height = '100%';
            camera.aspect = w / h;
            camera.position.z = camera.aspect < 1 ? 9.5 : 7;
            camera.updateProjectionMatrix();
        };
        resize();
        const observer = new ResizeObserver(resize);
        observer.observe(mount);

        // Mouse parallax
        const target = { x: 0, y: 0 };
        const onMove = (e: PointerEvent) => {
            target.x = (e.clientX / window.innerWidth - 0.5) * 2;
            target.y = (e.clientY / window.innerHeight - 0.5) * 2;
        };
        window.addEventListener('pointermove', onMove);

        const clock = new THREE.Clock();
        let frame = 0;

        const render = () => {
            const dt = Math.min(clock.getDelta(), 0.05);
            uniforms.uTime.value += dt;

            group.rotation.y += (target.x * 0.35 - group.rotation.y) * 0.04;
            group.rotation.x += (target.y * 0.2 - group.rotation.x) * 0.04;
            group.position.y = Math.sin(uniforms.uTime.value * 0.8) * 0.08;

            ribbonMeshes.forEach(({ mesh, spin }) => {
                mesh.rotation.x += spin[0] * dt;
                mesh.rotation.y += spin[1] * dt;
                mesh.rotation.z += spin[2] * dt;
            });

            stars.rotation.y += dt * 0.02;
            stars.rotation.x += dt * 0.01;

            renderer.render(scene, camera);

            if (!reduceMotion) {
                frame = requestAnimationFrame(render);
            }
        };
        render();

        return () => {
            cancelAnimationFrame(frame);
            observer.disconnect();
            window.removeEventListener('pointermove', onMove);

            scene.traverse((obj) => {
                const mesh = obj as THREE.Mesh;
                mesh.geometry?.dispose();
                const material = mesh.material as THREE.Material | THREE.Material[] | undefined;
                if (Array.isArray(material)) material.forEach((m) => m.dispose());
                else material?.dispose();
            });

            renderer.dispose();
            renderer.domElement.remove();
        };
    }, []);

    return <div ref={mountRef} className={className} aria-hidden="true" />;
}