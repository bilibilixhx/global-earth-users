const socket = io();
let world;
let myLocation = null;
let allUsers = new Map(); // Store all user locations

// Elements
const globeContainer = document.getElementById('globe-container');
const overlay = document.getElementById('overlay');
const enterBtn = document.getElementById('enter-btn');
const statusMsg = document.getElementById('status-message');
const statsPanel = document.getElementById('stats-panel');
const userCount = document.getElementById('user-count');

// Initialize the 3D Globe
function initGlobe() {
    world = Globe()(globeContainer)
        .globeImageUrl('https://unpkg.com/three-globe/example/img/earth-blue-marble.jpg')
        .bumpImageUrl('https://unpkg.com/three-globe/example/img/earth-topology.png')
        .backgroundImageUrl('https://unpkg.com/three-globe/example/img/night-sky.png')
        .pointAltitude(0.01)
        .pointColor(d => d.id === socket.id ? '#ff0000' : '#00f2fe')
        .pointRadius(d => d.id === socket.id ? 0.3 : 0.2)
        .pointsMerge(false) // So we can update dynamically without rebuilding the entire geometry
        .pointResolution(32)
        .pointLabel(d => d.id === socket.id ? 'You' : 'Other User')
        .arcsData([])
        .arcColor(() => '#00f2fe')
        .arcDashLength(0.4)
        .arcDashGap(0.2)
        .arcDashAnimateTime(1500)
        .arcStroke(0.5);

    // Auto-rotate the globe slowly until the user enters
    world.controls().autoRotate = true;
    world.controls().autoRotateSpeed = 1.0;
}

// Update the points on the globe based on all connected users
function updateGlobeData() {
    const pointsData = Array.from(allUsers.values());
    world.pointsData(pointsData);
    
    // Update the UI stat
    userCount.textContent = pointsData.length;
}

// Draw arcs from your location to all other users
function updateArcs() {
    if (!myLocation) return;
    
    const arcsData = [];
    allUsers.forEach((user, id) => {
        if (id !== socket.id) {
            arcsData.push({
                startLat: myLocation.lat,
                startLng: myLocation.lng,
                endLat: user.lat,
                endLng: user.lng
            });
        }
    });
    world.arcsData(arcsData);
}

// --- Socket.IO Event Handlers ---

socket.on('init_users', (users) => {
    users.forEach(u => allUsers.set(u.id, u));
    updateGlobeData();
    if (myLocation) updateArcs();
});

socket.on('user_joined', (user) => {
    allUsers.set(user.id, user);
    updateGlobeData();
    if (myLocation) updateArcs();
});

socket.on('user_moved', (user) => {
    allUsers.set(user.id, user);
    updateGlobeData();
    if (myLocation) updateArcs();
});

socket.on('user_left', (id) => {
    allUsers.delete(id);
    updateGlobeData();
    if (myLocation) updateArcs();
});

// --- UI Interaction ---

function enterWithLocation(lat, lng) {
    myLocation = { lat, lng };

    // Send our location to the server
    socket.emit('user_login', myLocation);

    // Add ourselves to the local map immediately
    allUsers.set(socket.id, { id: socket.id, lat, lng });
    updateGlobeData();
    updateArcs();

    // Hide the overlay
    overlay.style.opacity = '0';
    setTimeout(() => {
        overlay.style.display = 'none';
    }, 1000);

    // Show the stats panel
    statsPanel.classList.remove('hidden');

    // Stop auto-rotation and focus on the user's location
    world.controls().autoRotate = false;
    world.pointOfView({ lat, lng, altitude: 2 }, 2000);
}

enterBtn.addEventListener('click', () => {
    enterBtn.disabled = true;
    enterBtn.textContent = 'Locating...';
    statusMsg.textContent = '';

    if (!navigator.geolocation) {
        statusMsg.textContent = 'Geolocation is not supported. Using random location...';
        setTimeout(() => {
            enterWithLocation((Math.random() - 0.5) * 160, (Math.random() - 0.5) * 360);
        }, 1000);
        return;
    }

    navigator.geolocation.getCurrentPosition(
        (position) => {
            enterWithLocation(position.coords.latitude, position.coords.longitude);
            
            // Periodically update location in case user moves
            setInterval(() => {
                navigator.geolocation.getCurrentPosition(pos => {
                    const newLat = pos.coords.latitude;
                    const newLng = pos.coords.longitude;
                    if (newLat !== myLocation.lat || newLng !== myLocation.lng) {
                        myLocation = { lat: newLat, lng: newLng };
                        socket.emit('update_location', myLocation);
                        allUsers.set(socket.id, { id: socket.id, lat: newLat, lng: newLng });
                        updateGlobeData();
                        updateArcs();
                    }
                }, err => console.error(err));
            }, 30000); // Check every 30 seconds
        },
        (error) => {
            console.error(error);
            let errorMsg = "Location unavailable.";
            switch(error.code) {
                case error.PERMISSION_DENIED:
                    errorMsg = "Permission denied.";
                    break;
                case error.POSITION_UNAVAILABLE:
                    errorMsg = "Location information is unavailable.";
                    break;
                case error.TIMEOUT:
                    errorMsg = "Location request timed out.";
                    break;
            }
            statusMsg.textContent = errorMsg + " Using random location instead...";
            
            // Fallback to random location after a short delay
            setTimeout(() => {
                const randomLat = (Math.random() - 0.5) * 160; // -80 to 80 (avoid extreme poles)
                const randomLng = (Math.random() - 0.5) * 360; // -180 to 180
                enterWithLocation(randomLat, randomLng);
            }, 1500);
        }
    );
});

function resetButton() {
    enterBtn.disabled = false;
    enterBtn.textContent = 'Enter Earth';
}

// Handle window resize
window.addEventListener('resize', () => {
    if (world) {
        world.width(window.innerWidth);
        world.height(window.innerHeight);
    }
});

// Init on load
initGlobe();
