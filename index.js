const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');

const app = express();
app.use(cors());

const server = http.createServer(app);
const io = new Server(server, {
    cors: {
        origin: "*", // Allow all origins for simplicity in development
        methods: ["GET", "POST"]
    }
});

// Store room states
const rooms = new Map();

io.on('connection', (socket) => {
    console.log('User connected:', socket.id);

    socket.on('create_room', () => {
        const roomId = Math.random().toString(36).substring(2, 8).toUpperCase();
        rooms.set(roomId, {
            players: [socket.id],
            game: null // Could store fen here if we wanted server-side validation
        });
        socket.join(roomId);
        socket.emit('room_created', roomId);
        console.log(`Room created: ${roomId} by ${socket.id}`);
    });

    socket.on('join_room', (roomId) => {
        console.log(`[SERVER] Join request from ${socket.id} for room ${roomId}`);
        console.log(`[SERVER] Existing rooms:`, Array.from(rooms.keys()));
        const room = rooms.get(roomId);
        if (room) {
            if (room.players.length < 2) {
                room.players.push(socket.id);
                socket.join(roomId);
                // Notify both players to start
                io.to(roomId).emit('game_start', {
                    white: room.players[0],
                    black: room.players[1]
                });
                console.log(`User ${socket.id} joined room ${roomId}`);
            } else {
                socket.emit('error', 'Room is full');
            }
        } else {
            socket.emit('error', 'Room not found');
        }
    });

    socket.on('move', ({ roomId, move, fen }) => {
        // Broadcast move to other player in the room
        socket.to(roomId).emit('move_received', { move, fen });
    });

    socket.on('disconnect', () => {
        console.log('User disconnected:', socket.id);
        // logic to handle player leaving a room could go here
        // For simplicity, we might just leave the room open or notify opp
    });
});

const PORT = process.env.PORT || 3001;
server.listen(PORT, () => {
    console.log(`SERVER RUNNING ON PORT ${PORT}`);
});
