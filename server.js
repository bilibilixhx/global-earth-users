const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

// Store connected users and their locations
const users = new Map();

app.use(express.static(path.join(__dirname, 'public')));

io.on('connection', (socket) => {
    console.log('A user connected:', socket.id);

    // Send the current list of users to the newly connected user
    socket.emit('init_users', Array.from(users.values()));

    socket.on('user_login', (data) => {
        const userInfo = {
            id: socket.id,
            lat: data.lat,
            lng: data.lng,
            timestamp: Date.now()
        };
        
        users.set(socket.id, userInfo);
        
        // Broadcast to all OTHER users that a new user joined
        socket.broadcast.emit('user_joined', userInfo);
        console.log(`User ${socket.id} logged in at [${data.lat}, ${data.lng}]`);
    });

    socket.on('update_location', (data) => {
        if (users.has(socket.id)) {
            const userInfo = users.get(socket.id);
            userInfo.lat = data.lat;
            userInfo.lng = data.lng;
            userInfo.timestamp = Date.now();
            users.set(socket.id, userInfo);
            
            // Broadcast the updated location
            socket.broadcast.emit('user_moved', userInfo);
        }
    });

    socket.on('disconnect', () => {
        console.log('User disconnected:', socket.id);
        if (users.has(socket.id)) {
            users.delete(socket.id);
            io.emit('user_left', socket.id);
        }
    });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
    console.log(`Server is running on http://localhost:${PORT}`);
});
