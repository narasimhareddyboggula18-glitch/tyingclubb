const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

// Serve static files from current directory
app.use(express.static(path.join(__dirname, '')));

const WORD_LIST = [
    "the", "be", "of", "and", "a", "to", "in", "he", "have", "it", "that", "for", "they", "I", "with", 
    "as", "not", "on", "she", "at", "by", "this", "we", "you", "do", "but", "from", "or", "which", "one", 
    "would", "all", "will", "there", "say", "who", "make", "when", "can", "more", "if", "no", "man", "out", 
    "other", "so", "what", "time", "up", "go", "about", "than", "into", "could", "state", "only", "new", 
    "year", "some", "take", "come", "these", "know", "see", "use", "get", "like", "then", "first", "any", 
    "work", "now", "may", "such", "give", "over", "think", "most", "even", "find", "day", "also", "after", 
    "way", "many", "must", "look", "before", "great", "back", "through", "long", "where", "much", "should"
];

function generateWords(count) {
    let words = [];
    for(let i=0; i<count; i++) {
        words.push(WORD_LIST[Math.floor(Math.random() * WORD_LIST.length)]);
    }
    return words;
}

// Multiplayer memory states
let waitingPlayers = [];
let activeArenas = {}; // roomId -> { players: {id: {name, progress, wpm}}, words: [], duration: 30, timerId: null }

io.on('connection', (socket) => {
    console.log('User connected:', socket.id);

    socket.on('joinArena', (data) => {
        const player = {
            id: socket.id,
            name: data.name || 'Anonymous',
            progress: 0,
            wpm: 0,
            socket: socket
        };

        waitingPlayers.push(player);
        console.log(`Player ${player.name} joined matchmaking. Queue size: ${waitingPlayers.length}`);

        // Every 2 players forms an arena. Or after a timeout, 1 player runs a solo-multiplayer track if no one else joins.
        // For simplicity, let's just create an arena immediately for demo or wait for 2.
        // To make it easy to test, let's start a game if 2 people join, OR after 3 seconds if only 1 is waiting.
        
        checkMatchmaking();
    });

    socket.on('progress', (data) => {
        // Find which arena the player is in
        const [roomId] = Array.from(socket.rooms).filter(r => r !== socket.id);
        if (roomId && activeArenas[roomId]) {
            const arena = activeArenas[roomId];
            if (arena.players[socket.id]) {
                arena.players[socket.id].progress = data.progress;
                arena.players[socket.id].wpm = data.wpm;
                
                // Broadcast to everyone in room
                const playerStates = Object.values(arena.players).map(p => ({
                    id: p.id,
                    name: p.name,
                    progress: p.progress,
                    wpm: p.wpm
                }));
                io.to(roomId).emit('updateProgress', playerStates);
            }
        }
    });

    socket.on('disconnect', () => {
        console.log('User disconnected:', socket.id);
        waitingPlayers = waitingPlayers.filter(p => p.id !== socket.id);
        
        // Remove from active arenas
        for (const roomId in activeArenas) {
            const arena = activeArenas[roomId];
            if (arena.players[socket.id]) {
                delete arena.players[socket.id];
            }
        }
    });
});

let matchTimer = null;

function checkMatchmaking() {
    if (waitingPlayers.length >= 2) {
        startMatch(waitingPlayers.splice(0, 2));
        if(matchTimer) clearTimeout(matchTimer);
    } else if (waitingPlayers.length === 1 && !matchTimer) {
        // Start a match anyway after 3 seconds with AI or solo
        matchTimer = setTimeout(() => {
            if (waitingPlayers.length > 0) {
                startMatch(waitingPlayers.splice(0, waitingPlayers.length));
            }
            matchTimer = null;
        }, 5000); // Wait 5 seconds for opponent
    }
}

function startMatch(players) {
    const roomId = 'arena_' + Math.random().toString(36).substring(7);
    const gameDuration = 30; // 30 seconds
    const generatedWords = generateWords(60);

    const arena = {
        players: {},
        words: generatedWords,
        duration: gameDuration,
        timerId: null
    };

    players.forEach(p => {
        p.socket.join(roomId);
        arena.players[p.id] = {
            id: p.id,
            name: p.name,
            progress: 0,
            wpm: 0
        };
    });

    activeArenas[roomId] = arena;

    // Send game start event to clients
    io.to(roomId).emit('gameStart', {
        words: generatedWords,
        duration: gameDuration
    });

    // End match after duration
    arena.timerId = setTimeout(() => {
        io.to(roomId).emit('gameEnd', arena.players);
        delete activeArenas[roomId];
    }, gameDuration * 1000 + 1000); // 1 sec buffer
}

const PORT = process.env.PORT || 3000;
if (process.env.NODE_ENV !== 'production' && !process.env.VERCEL) {
    server.listen(PORT, () => {
        console.log(`TypeFlow server running on http://localhost:${PORT}`);
    });
}

// Required for Vercel @vercel/node builder integration
module.exports = app;
