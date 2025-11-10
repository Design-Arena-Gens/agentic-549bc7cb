import * as THREE from 'three';

// Game state
const state = {
    isPlaying: false,
    selectedBlock: 'grass',
    blockCount: 0,
    fps: 0
};

// Block types with colors
const blockTypes = {
    grass: { color: 0x7CFC00, top: 0x90EE90, side: 0x8B4513 },
    dirt: { color: 0x8B4513 },
    stone: { color: 0x808080 },
    wood: { color: 0xDEB887 },
    sand: { color: 0xF4A460 }
};

// Scene setup
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x87CEEB);
scene.fog = new THREE.Fog(0x87CEEB, 50, 200);

const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.appendChild(renderer.domElement);

// Lighting
const ambientLight = new THREE.AmbientLight(0xffffff, 0.6);
scene.add(ambientLight);

const directionalLight = new THREE.DirectionalLight(0xffffff, 0.8);
directionalLight.position.set(50, 100, 50);
directionalLight.castShadow = true;
directionalLight.shadow.camera.left = -100;
directionalLight.shadow.camera.right = 100;
directionalLight.shadow.camera.top = 100;
directionalLight.shadow.camera.bottom = -100;
directionalLight.shadow.mapSize.width = 2048;
directionalLight.shadow.mapSize.height = 2048;
scene.add(directionalLight);

// Player setup
const player = {
    position: new THREE.Vector3(0, 10, 0),
    velocity: new THREE.Vector3(0, 0, 0),
    rotation: new THREE.Euler(0, 0, 0),
    speed: 0.15,
    sprintMultiplier: 1.8,
    jumpForce: 0.3,
    onGround: false,
    height: 1.8,
    radius: 0.3
};

camera.position.copy(player.position);

// Controls
const keys = {};
const mouse = { x: 0, y: 0, locked: false };

document.addEventListener('keydown', (e) => keys[e.code] = true);
document.addEventListener('keyup', (e) => keys[e.code] = false);

// Block selection with number keys
document.addEventListener('keydown', (e) => {
    const blockArray = Object.keys(blockTypes);
    if (e.code >= 'Digit1' && e.code <= 'Digit5') {
        const index = parseInt(e.code.replace('Digit', '')) - 1;
        if (index < blockArray.length) {
            state.selectedBlock = blockArray[index];
            updateBlockSelector();
        }
    }
});

// Mouse controls
document.addEventListener('mousemove', (e) => {
    if (!mouse.locked) return;

    const sensitivity = 0.002;
    player.rotation.y -= e.movementX * sensitivity;
    player.rotation.x -= e.movementY * sensitivity;
    player.rotation.x = Math.max(-Math.PI / 2, Math.min(Math.PI / 2, player.rotation.x));
});

// Pointer lock
document.addEventListener('click', () => {
    if (!state.isPlaying) {
        document.getElementById('instructions').style.display = 'none';
        document.body.requestPointerLock();
        state.isPlaying = true;
    }
});

document.addEventListener('pointerlockchange', () => {
    mouse.locked = document.pointerLockElement === document.body;
});

// Raycaster for block interaction
const raycaster = new THREE.Raycaster();
raycaster.far = 10;

// World blocks storage
const blocks = new Map();
const blockSize = 2;

// Create block geometry (reuse for performance)
const blockGeometry = new THREE.BoxGeometry(blockSize, blockSize, blockSize);

function createBlock(type) {
    let material;
    const blockDef = blockTypes[type];

    if (blockDef.top) {
        // Grass block with different textures
        const materials = [
            new THREE.MeshLambertMaterial({ color: blockDef.side }), // right
            new THREE.MeshLambertMaterial({ color: blockDef.side }), // left
            new THREE.MeshLambertMaterial({ color: blockDef.top }), // top
            new THREE.MeshLambertMaterial({ color: blockDef.side }), // bottom
            new THREE.MeshLambertMaterial({ color: blockDef.side }), // front
            new THREE.MeshLambertMaterial({ color: blockDef.side })  // back
        ];
        material = materials;
    } else {
        material = new THREE.MeshLambertMaterial({ color: blockDef.color });
    }

    const mesh = new THREE.Mesh(blockGeometry, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
}

function getBlockKey(x, y, z) {
    return `${x},${y},${z}`;
}

function addBlock(x, y, z, type) {
    const key = getBlockKey(x, y, z);
    if (blocks.has(key)) return;

    const block = createBlock(type);
    block.position.set(x, y, z);
    block.userData = { type, x, y, z };
    scene.add(block);
    blocks.set(key, block);
    state.blockCount++;
    updateUI();
}

function removeBlock(x, y, z) {
    const key = getBlockKey(x, y, z);
    const block = blocks.get(key);
    if (block) {
        scene.remove(block);
        block.geometry.dispose();
        if (Array.isArray(block.material)) {
            block.material.forEach(m => m.dispose());
        } else {
            block.material.dispose();
        }
        blocks.delete(key);
        state.blockCount--;
        updateUI();
    }
}

function getBlockAt(x, y, z) {
    return blocks.get(getBlockKey(x, y, z));
}

// Generate initial terrain
function generateTerrain() {
    const size = 30;
    const halfSize = size / 2;

    for (let x = -halfSize; x < halfSize; x += blockSize) {
        for (let z = -halfSize; z < halfSize; z += blockSize) {
            // Simple terrain generation with noise-like pattern
            const dist = Math.sqrt(x * x + z * z);
            const height = Math.max(0, Math.floor(8 - dist / 5) * blockSize);

            for (let y = 0; y <= height; y += blockSize) {
                if (y === height) {
                    addBlock(x, y, z, 'grass');
                } else if (y >= height - 4) {
                    addBlock(x, y, z, 'dirt');
                } else {
                    addBlock(x, y, z, 'stone');
                }
            }

            // Add some trees
            if (Math.random() > 0.98 && height > 0) {
                const treeHeight = 6;
                for (let ty = 0; ty < treeHeight; ty++) {
                    addBlock(x, height + blockSize + ty * blockSize, z, 'wood');
                }
                // Leaves
                for (let lx = -blockSize; lx <= blockSize; lx += blockSize) {
                    for (let lz = -blockSize; lz <= blockSize; lz += blockSize) {
                        for (let ly = 0; ly < blockSize * 2; ly += blockSize) {
                            addBlock(x + lx, height + treeHeight * blockSize + ly, z + lz, 'grass');
                        }
                    }
                }
            }
        }
    }
}

// Mouse clicks for block interaction
document.addEventListener('mousedown', (e) => {
    if (!mouse.locked) return;

    raycaster.setFromCamera({ x: 0, y: 0 }, camera);
    const intersects = raycaster.intersectObjects(Array.from(blocks.values()));

    if (intersects.length > 0) {
        const intersect = intersects[0];
        const block = intersect.object;

        if (e.button === 0) { // Left click - break block
            removeBlock(block.userData.x, block.userData.y, block.userData.z);
        } else if (e.button === 2) { // Right click - place block
            const normal = intersect.face.normal;
            const newPos = new THREE.Vector3(
                block.userData.x + normal.x * blockSize,
                block.userData.y + normal.y * blockSize,
                block.userData.z + normal.z * blockSize
            );

            // Check if player would collide with new block
            const dist = player.position.distanceTo(newPos);
            if (dist > player.radius * 2) {
                addBlock(newPos.x, newPos.y, newPos.z, state.selectedBlock);
            }
        }
    }
});

document.addEventListener('contextmenu', (e) => e.preventDefault());

// Physics and collision
function checkCollision(pos) {
    const checkRadius = player.radius + 0.1;

    for (const block of blocks.values()) {
        const blockPos = block.position;
        const dx = Math.abs(pos.x - blockPos.x);
        const dy = Math.abs(pos.y - blockPos.y);
        const dz = Math.abs(pos.z - blockPos.z);

        if (dx < blockSize / 2 + checkRadius &&
            dy < blockSize / 2 + player.height / 2 &&
            dz < blockSize / 2 + checkRadius) {
            return true;
        }
    }
    return false;
}

function updatePlayer(delta) {
    if (!state.isPlaying) return;

    // Apply gravity
    player.velocity.y -= 0.02;

    // Movement
    const direction = new THREE.Vector3();
    const speed = player.speed * (keys.ShiftLeft ? player.sprintMultiplier : 1);

    if (keys.KeyW) direction.z -= speed;
    if (keys.KeyS) direction.z += speed;
    if (keys.KeyA) direction.x -= speed;
    if (keys.KeyD) direction.x += speed;

    // Rotate direction by player rotation
    direction.applyAxisAngle(new THREE.Vector3(0, 1, 0), player.rotation.y);

    // Jump
    if (keys.Space && player.onGround) {
        player.velocity.y = player.jumpForce;
        player.onGround = false;
    }

    // Apply movement with collision detection
    const newPos = player.position.clone();
    newPos.x += direction.x;
    if (!checkCollision(newPos)) {
        player.position.x = newPos.x;
    }

    newPos.set(player.position.x, player.position.y, player.position.z);
    newPos.z += direction.z;
    if (!checkCollision(newPos)) {
        player.position.z = newPos.z;
    }

    // Apply vertical velocity
    newPos.set(player.position.x, player.position.y + player.velocity.y, player.position.z);
    if (!checkCollision(newPos)) {
        player.position.y += player.velocity.y;
        player.onGround = false;
    } else {
        if (player.velocity.y < 0) {
            player.onGround = true;
        }
        player.velocity.y = 0;
    }

    // Update camera
    camera.position.copy(player.position);
    camera.rotation.order = 'YXZ';
    camera.rotation.y = player.rotation.y;
    camera.rotation.x = player.rotation.x;
}

// Block selector UI
function createBlockSelector() {
    const selector = document.getElementById('block-selector');
    Object.keys(blockTypes).forEach((type, index) => {
        const item = document.createElement('div');
        item.className = 'block-item';
        item.style.backgroundColor = `#${blockTypes[type].color.toString(16).padStart(6, '0')}`;
        item.title = type.toUpperCase();
        item.onclick = () => {
            state.selectedBlock = type;
            updateBlockSelector();
        };
        if (index === 0) item.classList.add('selected');
        selector.appendChild(item);
    });
}

function updateBlockSelector() {
    const items = document.querySelectorAll('.block-item');
    items.forEach((item, index) => {
        const type = Object.keys(blockTypes)[index];
        item.classList.toggle('selected', type === state.selectedBlock);
    });
}

// UI updates
function updateUI() {
    document.getElementById('block-count').textContent = state.blockCount;
}

// FPS counter
let lastTime = performance.now();
let frames = 0;
setInterval(() => {
    document.getElementById('fps').textContent = Math.round(frames);
    frames = 0;
}, 1000);

// Animation loop
function animate() {
    requestAnimationFrame(animate);

    const currentTime = performance.now();
    const delta = (currentTime - lastTime) / 1000;
    lastTime = currentTime;
    frames++;

    updatePlayer(delta);
    renderer.render(scene, camera);
}

// Handle window resize
window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
});

// Initialize
generateTerrain();
createBlockSelector();
updateUI();
animate();
