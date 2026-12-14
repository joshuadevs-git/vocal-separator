import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { Timer } from 'three';

const noise = /* glsl */ `
    vec3 mod289(vec3 x){ return x - floor(x * (1.0 / 289.0)) * 289.0; }
    vec4 mod289(vec4 x){ return x - floor(x * (1.0 / 289.0)) * 289.0; }
    vec4 permute(vec4 x){ return mod289(((x * 34.0) + 1.0) * x); }
    vec4 taylorInvSqrt(vec4 r){ return 1.79284291400159 - 0.85373472095314 * r; }

    float snoise(vec3 v){
        const vec2 C = vec2(1.0 / 6.0, 1.0 / 3.0);
        const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);
        vec3 i = floor(v + dot(v, C.yyy));
        vec3 x0 = v - i + dot(i, C.xxx);
        vec3 g = step(x0.yzx, x0.xyz);
        vec3 l = 1.0 - g;
        vec3 i1 = min(g.xyz, l.zxy);
        vec3 i2 = max(g.xyz, l.zxy);
        vec3 x1 = x0 - i1 + C.xxx;
        vec3 x2 = x0 - i2 + C.yyy;
        vec3 x3 = x0 - D.yyy;
        i = mod289(i);
        vec4 p = permute(permute(permute(
                    i.z + vec4(0.0, i1.z, i2.z, 1.0))
                  + i.y + vec4(0.0, i1.y, i2.y, 1.0))
                  + i.x + vec4(0.0, i1.x, i2.x, 1.0));
        float n_ = 0.142857142857;
        vec3 ns = n_ * D.wyz - D.xzx;
        vec4 j = p - 49.0 * floor(p * ns.z * ns.z);
        vec4 x_ = floor(j * ns.z);
        vec4 y_ = floor(j - 7.0 * x_);
        vec4 x = x_ * ns.x + ns.yyyy;
        vec4 y = y_ * ns.x + ns.yyyy;
        vec4 h = 1.0 - abs(x) - abs(y);
        vec4 b0 = vec4(x.xy, y.xy);
        vec4 b1 = vec4(x.zw, y.zw);
        vec4 s0 = floor(b0) * 2.0 + 1.0;
        vec4 s1 = floor(b1) * 2.0 + 1.0;
        vec4 sh = -step(h, vec4(0.0));
        vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy;
        vec4 a1 = b1.xzyw + s1.xzyw * sh.zzww;
        vec3 p0 = vec3(a0.xy, h.x);
        vec3 p1 = vec3(a0.zw, h.y);
        vec3 p2 = vec3(a1.xy, h.z);
        vec3 p3 = vec3(a1.zw, h.w);
        vec4 norm = taylorInvSqrt(vec4(dot(p0, p0), dot(p1, p1), dot(p2, p2), dot(p3, p3)));
        p0 *= norm.x; p1 *= norm.y; p2 *= norm.z; p3 *= norm.w;
        vec4 m = max(0.6 - vec4(dot(x0, x0), dot(x1, x1), dot(x2, x2), dot(x3, x3)), 0.0);
        m = m * m;
        return 42.0 * dot(m * m, vec4(dot(p0, x0), dot(p1, x1), dot(p2, x2), dot(p3, x3)));
    }
`;

const vertexShader = /* glsl */ `
    uniform float uTime;
    varying vec3 vWorldPos;
    varying vec3 vNormalW;
    varying float vH;
    varying vec2 vUv;

    ${noise}

    float height(vec2 p) {
        float t = uTime;
        float h = snoise(vec3(p * 0.22, t * 0.10)) * 1.1;
        h += snoise(vec3(p * 0.48 + 7.0, t * 0.14)) * 0.45;
        h += snoise(vec3(p * 0.90 + 13.0, t * 0.18)) * 0.12;
        return h;
    }

    void main() {
        vec2 p = position.xy;
        float e = 0.08;
        float h = height(p);
        float hx = height(p + vec2(e, 0.0));
        float hy = height(p + vec2(0.0, e));

        vec3 n = normalize(vec3(-(hx - h) / e, -(hy - h) / e, 1.0));

        vec3 displaced = vec3(p, h);
        vec4 world = modelMatrix * vec4(displaced, 1.0);

        vWorldPos = world.xyz;
        vNormalW = normalize(mat3(modelMatrix) * n);
        vH = h;
        vUv = uv;

        gl_Position = projectionMatrix * viewMatrix * world;
    }
`;

const fragmentShader = /* glsl */ `
    varying vec3 vWorldPos;
    varying vec3 vNormalW;
    varying float vH;
    varying vec2 vUv;

    void main() {
        vec3 N = normalize(vNormalW);
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 L = normalize(vec3(-0.4, 0.8, 0.5));
        vec3 H = normalize(L + V);

        float diff = max(dot(N, L), 0.0);
        float fres = pow(1.0 - max(dot(N, V), 0.0), 3.0);
        float spec = pow(max(dot(N, H), 0.0), 60.0);
        float hn = smoothstep(-1.2, 1.4, vH);

        // Fine contour lines for a premium, technical look
        float scaled = vH * 7.0;
        float c = abs(fract(scaled) - 0.5);
        float w = fwidth(scaled);
        float line = 1.0 - smoothstep(0.0, w * 1.2, 0.5 - c);

        vec3 base = mix(vec3(0.02, 0.02, 0.07), vec3(0.10, 0.08, 0.34), hn);
        vec3 col = base + vec3(0.30, 0.20, 0.85) * diff * 0.35;
        col += mix(vec3(0.20, 0.40, 1.00), vec3(0.70, 0.30, 1.00), hn) * fres * 0.9;
        col += vec3(0.55, 0.65, 1.00) * spec * 0.6;
        col += vec3(0.45, 0.40, 1.00) * line * 0.12;

        // Fade the edges so the surface melts into the page background
        float d = length(vUv - 0.5);
        float alpha = 1.0 - smoothstep(0.28, 0.5, d);

        gl_FragColor = vec4(col, alpha);
    }
`;

export default function FlowBackground({ className = '' }: { className?: string }) {
    const mountRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const mount = mountRef.current;
        if (!mount) return;

        const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

        let renderer: THREE.WebGLRenderer;
        try {
            renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
        } catch {
            return; // No WebGL: the page still works without the background
        }

        renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
        renderer.setClearColor(0x000000, 0);
        mount.appendChild(renderer.domElement);
        renderer.domElement.style.display = 'block';

        const scene = new THREE.Scene();
        const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100);
        camera.position.set(0, 1.6, 7);
        camera.lookAt(0, 0.2, 0);

        const uniforms = { uTime: { value: 0 } };
        const rig = new THREE.Group();
        scene.add(rig);

        // Flowing silk surface
        const surface = new THREE.Mesh(
            new THREE.PlaneGeometry(34, 34, 240, 240),
            new THREE.ShaderMaterial({
                vertexShader,
                fragmentShader,
                uniforms,
                transparent: true,
                depthWrite: false,
                side: THREE.DoubleSide,
            })
        );
        surface.rotation.x = -Math.PI / 2.5;
        surface.position.y = -1.6;
        rig.add(surface);

        // Soft floating dust
        const count = 260;
        const positions = new Float32Array(count * 3);
        for (let i = 0; i < count; i++) {
            positions[i * 3] = (Math.random() - 0.5) * 22;
            positions[i * 3 + 1] = Math.random() * 7 - 1;
            positions[i * 3 + 2] = (Math.random() - 0.5) * 14;
        }
        const dustGeo = new THREE.BufferGeometry();
        dustGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        const dust = new THREE.Points(
            dustGeo,
            new THREE.PointsMaterial({
                color: 0x9fb4ff,
                size: 0.025,
                transparent: true,
                opacity: 0.55,
                blending: THREE.AdditiveBlending,
                depthWrite: false,
            })
        );
        rig.add(dust);

        const resize = () => {
            const { clientWidth: w, clientHeight: h } = mount;
            if (!w || !h) return;
            renderer.setSize(w, h, false);
            renderer.domElement.style.width = '100%';
            renderer.domElement.style.height = '100%';
            camera.aspect = w / h;
            camera.position.z = camera.aspect < 1 ? 10 : 7;
            camera.updateProjectionMatrix();
        };
        resize();
        const observer = new ResizeObserver(resize);
        observer.observe(mount);

        // Gentle mouse parallax
        const target = { x: 0, y: 0 };
        const onMove = (e: PointerEvent) => {
            target.x = (e.clientX / window.innerWidth - 0.5) * 2;
            target.y = (e.clientY / window.innerHeight - 0.5) * 2;
        };
        window.addEventListener('pointermove', onMove);

        const timer = new Timer();
let frame = 0;

const render = () => {
    timer.update();

    const dt = Math.min(timer.getDelta(), 0.05);
    uniforms.uTime.value += dt;

            rig.rotation.y += (target.x * 0.12 - rig.rotation.y) * 0.03;
            rig.rotation.x += (target.y * 0.06 - rig.rotation.x) * 0.03;

            dust.position.y = Math.sin(uniforms.uTime.value * 0.15) * 0.25;
            dust.rotation.y += dt * 0.015;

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
            renderer.dispose();
            renderer.domElement.remove();
        };
    }, []);

    return <div ref={mountRef} className={className} aria-hidden="true" />;
}