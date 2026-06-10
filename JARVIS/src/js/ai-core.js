class AICore {
  constructor() {
    this.canvas = document.getElementById('aiSphereCanvas');
    this.scene = null;
    this.camera = null;
    this.renderer = null;
    this.sphere = null;
    this.particles = null;
    this.connections = null;
    this.clock = new THREE.Clock();
    this.nodes = [];
    this.nodeCount = 350;
    this.connectionCount = 600;
    this.connectionLines = [];
    this.init();
  }

  init() {
    const container = this.canvas.parentElement;
    const width = container.clientWidth;
    const height = container.clientHeight;

    this.scene = new THREE.Scene();

    this.camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 1000);
    this.camera.position.set(0, 0, 8);

    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      alpha: true,
      antialias: true,
    });
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setClearColor(0x000000, 0);

    this.createSphere();
    this.createParticles();
    this.createConnections();
    this.createOuterRings();
    this.animate();

    window.addEventListener('resize', () => this.resize());
  }

  createSphere() {
    const geometry = new THREE.SphereGeometry(2.2, 48, 48);
    const material = new THREE.MeshPhongMaterial({
      color: 0x00d4ff,
      emissive: 0x00d4ff,
      emissiveIntensity: 0.08,
      transparent: true,
      opacity: 0.12,
      wireframe: true,
    });
    this.sphere = new THREE.Mesh(geometry, material);
    this.scene.add(this.sphere);

    const innerGeo = new THREE.SphereGeometry(1.8, 32, 32);
    const innerMat = new THREE.MeshPhongMaterial({
      color: 0x0044ff,
      emissive: 0x0044ff,
      emissiveIntensity: 0.05,
      transparent: true,
      opacity: 0.08,
      wireframe: true,
    });
    this.innerSphere = new THREE.Mesh(innerGeo, innerMat);
    this.scene.add(this.innerSphere);

    const glowGeo = new THREE.SphereGeometry(2.4, 32, 32);
    const glowMat = new THREE.ShaderMaterial({
      uniforms: {
        time: { value: 0 },
      },
      vertexShader: `
        varying vec3 vNormal;
        varying vec3 vPosition;
        void main() {
          vNormal = normalize(normalMatrix * normal);
          vPosition = (modelViewMatrix * vec4(position, 1.0)).xyz;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float time;
        varying vec3 vNormal;
        varying vec3 vPosition;

        void main() {
          float intensity = pow(0.65 - dot(vNormal, vec3(0.0, 0.0, 1.0)), 2.0);
          float pulse = 0.5 + 0.5 * sin(time * 0.5 + vPosition.x * 2.0 + vPosition.y * 2.0);
          gl_FragColor = vec4(0.0, 0.83, 1.0, intensity * 0.25 * pulse);
        }
      `,
      transparent: true,
      blending: THREE.AdditiveBlending,
      side: THREE.BackSide,
    });
    this.glowSphere = new THREE.Mesh(glowGeo, glowMat);
    this.scene.add(this.glowSphere);

    const ambient = new THREE.AmbientLight(0x004488, 0.3);
    this.scene.add(ambient);

    const light = new THREE.PointLight(0x00d4ff, 1, 20);
    light.position.set(2, 3, 5);
    this.scene.add(light);

    const light2 = new THREE.PointLight(0x0066ff, 0.5, 20);
    light2.position.set(-3, -1, 4);
    this.scene.add(light2);
  }

  createParticles() {
    const geometry = new THREE.BufferGeometry();
    const positions = new Float32Array(this.nodeCount * 3);
    const sizes = new Float32Array(this.nodeCount);
    const colors = new Float32Array(this.nodeCount * 3);

    for (let i = 0; i < this.nodeCount; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const r = 2.0 + (Math.random() - 0.5) * 0.8;

      positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
      positions[i * 3 + 2] = r * Math.cos(phi);

      sizes[i] = 0.02 + Math.random() * 0.06;

      const brightness = 0.3 + Math.random() * 0.7;
      colors[i * 3] = 0.0 + brightness * 0.2;
      colors[i * 3 + 1] = 0.83 * brightness;
      colors[i * 3 + 2] = 1.0 * brightness;
    }

    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('size', new THREE.BufferAttribute(sizes, 1));
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const material = new THREE.PointsMaterial({
      size: 0.06,
      vertexColors: true,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      sizeAttenuation: true,
    });

    this.particles = new THREE.Points(geometry, material);
    this.scene.add(this.particles);

    this.nodes = positions;
  }

  createConnections() {
    const geometry = new THREE.BufferGeometry();
    const positions = new Float32Array(this.connectionCount * 6);

    for (let i = 0; i < this.connectionCount; i++) {
      const idx1 = Math.floor(Math.random() * this.nodeCount);
      let idx2 = Math.floor(Math.random() * this.nodeCount);
      while (idx2 === idx1) idx2 = Math.floor(Math.random() * this.nodeCount);

      positions[i * 6] = this.nodes[idx1 * 3];
      positions[i * 6 + 1] = this.nodes[idx1 * 3 + 1];
      positions[i * 6 + 2] = this.nodes[idx1 * 3 + 2];
      positions[i * 6 + 3] = this.nodes[idx2 * 3];
      positions[i * 6 + 4] = this.nodes[idx2 * 3 + 1];
      positions[i * 6 + 5] = this.nodes[idx2 * 3 + 2];
    }

    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));

    const material = new THREE.LineBasicMaterial({
      color: 0x00d4ff,
      transparent: true,
      opacity: 0.08,
      blending: THREE.AdditiveBlending,
    });

    this.connections = new THREE.LineSegments(geometry, material);
    this.scene.add(this.connections);
  }

  createOuterRings() {
    const ringCount = 3;
    this.rings = [];

    for (let i = 0; i < ringCount; i++) {
      const radius = 2.8 + i * 0.4;
      const segments = 64;
      const geometry = new THREE.BufferGeometry();
      const positions = new Float32Array((segments + 1) * 3);

      for (let j = 0; j <= segments; j++) {
        const theta = (j / segments) * Math.PI * 2;
        const x = radius * Math.cos(theta);
        const y = radius * Math.sin(theta) * 0.3;
        const z = radius * Math.sin(theta) * 0.3;

        const rot = i * Math.PI / 3;
        const finalX = x;
        const finalY = y * Math.cos(rot) - z * Math.sin(rot);
        const finalZ = y * Math.sin(rot) + z * Math.cos(rot);

        positions[j * 3] = finalX;
        positions[j * 3 + 1] = finalY;
        positions[j * 3 + 2] = finalZ;
      }

      geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));

      const material = new THREE.LineBasicMaterial({
        color: 0x00d4ff,
        transparent: true,
        opacity: 0.1 - i * 0.02,
        blending: THREE.AdditiveBlending,
      });

      const ring = new THREE.Line(geometry, material);
      ring.userData = { radius, speed: 0.1 + i * 0.05, angle: 0 };
      this.scene.add(ring);
      this.rings.push(ring);
    }
  }

  updateConnections(time) {
    const positions = this.connections.geometry.attributes.position.array;

    for (let i = 0; i < this.connectionCount; i++) {
      const idx1 = Math.floor(Math.random() * this.nodeCount);
      let idx2 = Math.floor(Math.random() * this.nodeCount);
      while (idx2 === idx1) idx2 = Math.floor(Math.random() * this.nodeCount);

      if (Math.random() < 0.005) {
        positions[i * 6] = this.nodes[idx1 * 3];
        positions[i * 6 + 1] = this.nodes[idx1 * 3 + 1];
        positions[i * 6 + 2] = this.nodes[idx1 * 3 + 2];
        positions[i * 6 + 3] = this.nodes[idx2 * 3];
        positions[i * 6 + 4] = this.nodes[idx2 * 3 + 1];
        positions[i * 6 + 5] = this.nodes[idx2 * 3 + 2];
      }
    }

    this.connections.geometry.attributes.position.needsUpdate = true;

    const activeRatio = 0.3 + 0.3 * (0.5 + 0.5 * Math.sin(time * 0.3));
    this.connections.material.opacity = 0.05 + activeRatio * 0.1;
  }

  animate() {
    requestAnimationFrame(() => this.animate());

    const time = this.clock.getElapsedTime();

    this.sphere.rotation.x = time * 0.08;
    this.sphere.rotation.y = time * 0.12;

    this.innerSphere.rotation.x = -time * 0.06;
    this.innerSphere.rotation.y = -time * 0.1;

    this.glowSphere.material.uniforms.time.value = time;
    this.glowSphere.rotation.x = time * 0.04;
    this.glowSphere.rotation.y = time * 0.07;

    this.particles.rotation.x = time * 0.05;
    this.particles.rotation.y = time * 0.08;

    this.connections.rotation.x = time * 0.05;
    this.connections.rotation.y = time * 0.08;

    this.rings.forEach((ring) => {
      ring.userData.angle += ring.userData.speed * 0.01;
      ring.rotation.x = time * 0.02 * ring.userData.speed;
      ring.rotation.y = ring.userData.angle;
    });

    this.updateConnections(time);

    this.renderer.render(this.scene, this.camera);
  }

  resize() {
    const container = this.canvas.parentElement;
    const width = container.clientWidth;
    const height = container.clientHeight;

    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  }

  setActivity(intensity) {
    const baseSpeed = 0.08;
    this.sphere.rotation.y += intensity * baseSpeed;
    this.particles.material.size = 0.06 + intensity * 0.04;
  }
}

let aiCore = null;

document.addEventListener('DOMContentLoaded', () => {
  if (typeof THREE !== 'undefined') {
    aiCore = new AICore();
  }
});
