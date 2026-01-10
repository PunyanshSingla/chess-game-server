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
// Structure: { white: string | null, black: string | null, fen: string }
const rooms = new Map();

io.on('connection', (socket) => {
    console.log('User connected:', socket.id);

    socket.on('create_room', () => {
        const roomId = Math.random().toString(36).substring(2, 8).toUpperCase();
        rooms.set(roomId, {
            white: socket.id,
            black: null,
            fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1' // Start FEN
        });
        socket.join(roomId);
        socket.emit('room_created', roomId);
        console.log(`Room created: ${roomId} by ${socket.id}`);
    });

    socket.on('join_room', (roomId) => {
        const room = rooms.get(roomId);
        if (room) {
            // Try to assign a color slot if available
            let assignedColor = null;
            
            if (!room.white) {
                room.white = socket.id;
                assignedColor = 'w';
            } else if (!room.black) {
                room.black = socket.id;
                assignedColor = 'b';
            }

            if (assignedColor) {
                socket.join(roomId);
                console.log(`User ${socket.id} joined room ${roomId} as ${assignedColor}`);
                
                // If the room is now full (or has both players), notify everyone
                // We send the current FEN so re-joiners get the latest state
                if (room.white && room.black) {
                     io.to(roomId).emit('game_start', {
                        white: room.white,
                        black: room.black,
                        fen: room.fen
                     });
                }
            } else {
                // Room is full
                socket.emit('error', 'Room is full');
            }
        } else {
            socket.emit('error', 'Room not found');
        }
    });

    socket.on('move', ({ roomId, move, fen }) => {
        const room = rooms.get(roomId);
        if (room) {
            room.fen = fen; // Update server state
            // Broadcast move to other player in the room
            socket.to(roomId).emit('move_received', { move, fen });
        }
    });

    socket.on('disconnect', () => {
        console.log('User disconnected:', socket.id);
        // Clean up player from room but keep room/game alive for reconnection
        rooms.forEach((room, roomId) => {
            if (room.white === socket.id) {
                room.white = null;
            } else if (room.black === socket.id) {
                room.black = null;
            }
            // Optional: If both empty, set a timeout to delete room?
            // For now, we leave it in memory (will be wiped if server restarts)
        });
    });
});

const PORT = process.env.PORT || 3001;
server.listen(PORT, () => {
    console.log(`SERVER RUNNING ON PORT ${PORT}`);
});
