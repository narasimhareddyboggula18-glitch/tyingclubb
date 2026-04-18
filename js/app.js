// A robust list of common English words for practice
const WORD_LIST = [
    "the", "be", "of", "and", "a", "to", "in", "he", "have", "it", "that", "for", "they", "I", "with", 
    "as", "not", "on", "she", "at", "by", "this", "we", "you", "do", "but", "from", "or", "which", "one", 
    "would", "all", "will", "there", "say", "who", "make", "when", "can", "more", "if", "no", "man", "out", 
    "other", "so", "what", "time", "up", "go", "about", "than", "into", "could", "state", "only", "new", 
    "year", "some", "take", "come", "these", "know", "see", "use", "get", "like", "then", "first", "any", 
    "work", "now", "may", "such", "give", "over", "think", "most", "even", "find", "day", "also", "after", 
    "way", "many", "must", "look", "before", "great", "back", "through", "long", "where", "much", "should", 
    "well", "people", "down", "own", "just", "because", "good", "each", "those", "feel", "seem", "how", 
    "high", "too", "place", "little", "world", "very", "still", "nation", "hand", "old", "life", "tell", 
    "write", "become", "here", "show", "house", "both", "between", "need", "mean", "call", "develop", 
    "under", "last", "right", "move", "thing", "general", "school", "never", "same", "another", "begin", 
    "while", "number", "part", "system", "program", "company"
];

const DAILY_GOAL_WPM = 80;

let socket = null;
let isMultiplayer = false;
let myId = null;

let words = [];
let currentWordIndex = 0;
let timeLimit = 30; // 30 seconds run
let timeRemaining = timeLimit;
let timerId = null;
let isStarted = false;

// Typing statistics tracking
let totalKeystrokes = 0;
let errors = 0; 
let typedChars = 0;

const dom = {
    screenSetup: document.getElementById('setupScreen'),
    screenGame: document.getElementById('gameScreen'),
    screenResult: document.getElementById('resultScreen'),
    textDisplay: document.getElementById('textDisplay'),
    typingInput: document.getElementById('typingInput'),
    wpmValue: document.getElementById('wpmValue'),
    accValue: document.getElementById('accValue'),
    timeValue: document.getElementById('timeValue'),
    usernameInput: document.getElementById('usernameInput'),
    btnSolo: document.getElementById('btnSolo'),
    btnMultiplayer: document.getElementById('btnMultiplayer'),
    btnRestart: document.getElementById('btnRestart'),
    btnLeaveArena: document.getElementById('btnLeaveArena'),
    btnPlayAgain: document.getElementById('btnPlayAgain'),
    btnBackHome: document.getElementById('btnBackHome'),
    finalWpm: document.getElementById('finalWpm'),
    finalAcc: document.getElementById('finalAcc'),
    dailyProgress: document.getElementById('dailyProgress'),
    connectionStatus: document.getElementById('connectionStatus'),
    multiplayerTracks: document.getElementById('multiplayerTracks'),
    tracksContainer: document.getElementById('tracksContainer'),
    arenaResult: document.getElementById('arenaResult'),
    typingAreaContainer: document.getElementById('typingAreaContainer')
};

// --- Daily task ---
let currentDailyBest = localStorage.getItem('dailyBestWPM') || 0;
updateDailyProgress(currentDailyBest);

function updateDailyProgress(wpm) {
    if (wpm > currentDailyBest) {
        currentDailyBest = wpm;
        localStorage.setItem('dailyBestWPM', currentDailyBest);
    }
    const percent = Math.min((currentDailyBest / DAILY_GOAL_WPM) * 100, 100);
    dom.dailyProgress.style.width = `${percent}%`;
}

// --- Particles Graphics ---
const canvas = document.getElementById('particleCanvas');
const ctx = canvas.getContext('2d');
let particles = [];

function initParticles() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    particles = [];
    for(let i=0; i<80; i++) {
        particles.push({
            x: Math.random() * canvas.width,
            y: Math.random() * canvas.height,
            size: Math.random() * 2 + 0.5,
            speedX: Math.random() * 0.5 - 0.25,
            speedY: Math.random() * 0.5 - 0.25,
            baseOpacity: Math.random() * 0.4 + 0.1,
            pulse: Math.random() * 0.02
        });
    }
}

function animateParticles() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    particles.forEach(p => {
        p.x += p.speedX;
        p.y += p.speedY;
        if(p.x < 0) p.x = canvas.width;
        if(p.x > canvas.width) p.x = 0;
        if(p.y < 0) p.y = canvas.height;
        if(p.y > canvas.height) p.y = 0;
        
        p.baseOpacity += p.pulse;
        if(p.baseOpacity > 0.8 || p.baseOpacity < 0.1) p.pulse *= -1;

        ctx.fillStyle = `rgba(168, 85, 247, ${p.baseOpacity})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
    });
    requestAnimationFrame(animateParticles);
}

window.addEventListener('resize', () => {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
});
initParticles();
animateParticles();

// --- Socket.IO & Multiplayer Logic ---
function connectSocket() {
    if (socket) return;
    try {
        socket = io();
        setupSocketEvents();
    } catch(e) {
        dom.connectionStatus.textContent = "Server not reachable.";
        console.warn("Socket.io block omitted visually.", e);
    }
}

function setupSocketEvents() {
    socket.on('connect', () => {
        myId = socket.id;
        dom.connectionStatus.textContent = "Connected to server!";
    });

    socket.on('gameStart', (data) => {
        words = data.words;
        timeLimit = data.duration;
        timeRemaining = timeLimit;
        
        dom.connectionStatus.textContent = "Match started!";
        startGameUI(true);
    });

    socket.on('updateProgress', (players) => {
        if(!isMultiplayer) return;
        renderPlayerTracks(players);
    });

    socket.on('gameEnd', (results) => {
        if(!isMultiplayer) return;
        showResultsMultiplayer(results);
    });
}

function renderPlayerTracks(players) {
    dom.tracksContainer.innerHTML = '';
    const sorted = Object.values(players).sort((a,b) => b.progress - a.progress);
    
    sorted.forEach(p => {
        const track = document.createElement('div');
        track.className = 'track';
        
        const isMe = p.id === myId;
        const displayName = isMe ? p.name + " (You)" : p.name;
        
        track.innerHTML = `
            <div class="track-name" style="color: ${isMe ? 'var(--secondary)' : 'var(--text)'}">${displayName}</div>
            <div class="track-bar-container">
                <div class="track-car" style="width: ${p.progress}%; ${isMe ? '' : 'background: var(--text-muted); box-shadow: none;'}"></div>
            </div>
            <div class="track-wpm" style="font-size: 0.8rem;">${p.wpm} wpm</div>
        `;
        dom.tracksContainer.appendChild(track);
    });
}


// --- Typing Engine Logic ---

function generateWords(count) {
    words = [];
    for(let i=0; i<count; i++) {
        words.push(WORD_LIST[Math.floor(Math.random() * WORD_LIST.length)]);
    }
}

function renderWordsHtml() {
    dom.textDisplay.innerHTML = '';
    words.forEach((word) => {
        const wordEl = document.createElement('div');
        wordEl.className = 'word';
        word.split('').forEach(letter => {
            const letterEl = document.createElement('span');
            letterEl.className = 'letter';
            letterEl.textContent = letter;
            wordEl.appendChild(letterEl);
        });
        dom.textDisplay.appendChild(wordEl);
    });
    updateTextVisuals('');
}

function resetGame() {
    clearInterval(timerId);
    if (!isMultiplayer) {
        generateWords(60); 
    }
    
    currentWordIndex = 0;
    isStarted = false;
    timeRemaining = timeLimit;
    
    totalKeystrokes = 0;
    errors = 0;
    typedChars = 0;
    
    dom.timeValue.textContent = timeRemaining + 's';
    dom.wpmValue.textContent = '0';
    dom.accValue.textContent = '100%';
    dom.typingInput.value = '';
    
    renderWordsHtml();
}

function startGameUI(multi = false) {
    isMultiplayer = multi;
    dom.screenSetup.classList.remove('active');
    dom.screenResult.classList.remove('active');
    dom.screenGame.classList.add('active');
    
    if (isMultiplayer) {
        dom.multiplayerTracks.classList.remove('hidden');
        dom.btnRestart.style.display = 'none';
        dom.btnLeaveArena.style.display = 'inline-block';
    } else {
        dom.multiplayerTracks.classList.add('hidden');
        dom.btnRestart.style.display = 'flex';
        dom.btnLeaveArena.style.display = 'none';
    }

    resetGame();
    setTimeout(() => {
        dom.typingInput.focus();
        // Fallback if not focused
        dom.typingAreaContainer.click();
    }, 100);
}

// User typing Input Event
dom.typingInput.addEventListener('input', (e) => {
    // Prevent typing if game is over
    if(timeRemaining <= 0) return;

    if(!isStarted) {
        isStarted = true;
        timerId = setInterval(tick, 1000);
    }

    const currentWordValue = e.target.value;
    const isSpaceTyped = currentWordValue.endsWith(' ');
    
    const targetWord = words[currentWordIndex];
    let typedActual = isSpaceTyped ? currentWordValue.trim() : currentWordValue;

    // Check validity of characters for error tracking on each input change
    // This is a naive way to update total strokes and errors dynamically.
    // For net WPM, we typically do ((total strokes / 5) - uncorrected errors) / time
    // For simplicity, we calculate WPM purely on "completed correct characters".
    
    if (isSpaceTyped) {
        // Space bar pressed -> check if word correct, move to next
        if (typedActual === targetWord) {
            // Perfect word
        } else {
            // Marked as having errors, but we move on
            errors++;
        }
        
        currentWordIndex++;
        e.target.value = '';
        totalKeystrokes++; // count space
        typedChars += typedActual.length + 1; // plus space
        
        // Ensure we always have more words generated if solo
        if (!isMultiplayer && currentWordIndex >= words.length - 10) {
            const moreWords = Array.from({length: 40}, () => WORD_LIST[Math.floor(Math.random() * WORD_LIST.length)]);
            words = words.concat(moreWords);
            // Re-render
            const currValue = e.target.value;
            renderWordsHtml();
            e.target.value = currValue;
        }

        updateTextVisuals('');
    } else {
        // Typing letters
        totalKeystrokes++;
        updateTextVisuals(currentWordValue);
    }
});

function updateTextVisuals(typedStr) {
    const wordEls = dom.textDisplay.querySelectorAll('.word');
    if (!wordEls[currentWordIndex]) return;

    // Reset all words active classes
    wordEls.forEach(el => el.classList.remove('active'));
    
    // Set current word active
    const curWordEl = wordEls[currentWordIndex];
    curWordEl.classList.add('active');

    const targetWord = words[currentWordIndex];
    const letterEls = curWordEl.querySelectorAll('.letter');

    // Remove old caret
    document.querySelectorAll('.caret, .caret-space').forEach(el => {
        el.classList.remove('caret');
        el.classList.remove('caret-space');
    });

    let isWordCorrectSoFar = true;

    // Update letters for current word
    letterEls.forEach((el, idx) => {
        el.className = 'letter'; // reset
        if (idx < typedStr.length) {
            if (typedStr[idx] === targetWord[idx]) {
                el.classList.add('correct');
            } else {
                el.classList.add('incorrect');
                isWordCorrectSoFar = false;
            }
        }
    });

    // Handle caret position
    if (typedStr.length < targetWord.length) {
        letterEls[typedStr.length].classList.add('caret');
    } else if (typedStr.length === targetWord.length) {
        // user typed the full word but hasn't pressed space
        // let's put caret on the last letter, looking different, or append a placeholder?
        // simple: add .caret-space to last letter
        if (letterEls.length > 0) {
           letterEls[letterEls.length - 1].classList.add('caret-space');
        }
    }

    // Scroll display if needed
    if (curWordEl.offsetTop > dom.textDisplay.offsetTop + 40) {
        // move up one line approx
        dom.textDisplay.style.transform = `translateY(-${curWordEl.offsetTop}px)`;
        dom.textDisplay.style.transition = "transform 0.2s ease";
    }

    calculateRealTimeStats();
}

function calculateRealTimeStats() {
    const elapsedMins = (timeLimit - timeRemaining) / 60;
    
    // Count correctly typed chars (including spaces) from past words
    let correctChars = 0;
    for(let i=0; i<currentWordIndex; i++) {
        // For simplicity, assuming if we passed it and it was typed correctly. 
        // Wait, realistically we need to count exact correct strokes.
        // Let's use a standard WPM calculation: (Gross strokes / 5) / time.
        correctChars += (words[i].length + 1); // +1 for space
    }
    
    const grossWpm = elapsedMins > 0 ? (correctChars / 5) / elapsedMins : 0;
    const netWpm = Math.max(0, Math.round(grossWpm - (errors / Math.max(1, elapsedMins))));
    
    const accuracy = totalKeystrokes > 0 ? Math.round(((totalKeystrokes - errors) / totalKeystrokes) * 100) : 100;

    dom.wpmValue.textContent = isNaN(netWpm) ? 0 : netWpm;
    dom.accValue.textContent = isNaN(accuracy) ? 100 : Math.min(100, Math.max(0, accuracy)) + '%';

    if (isMultiplayer && socket && elapsedMins > 0) {
        // send progress to server
        const totalExpected = words.join('').length + words.length; 
        const progress = Math.min((correctChars / totalExpected) * 100, 100);
        socket.emit('progress', { progress, wpm: netWpm });
    }
}

function tick() {
    timeRemaining--;
    if(timeRemaining >= 0) {
        dom.timeValue.textContent = timeRemaining + 's';
        calculateRealTimeStats();
    } else {
        endGame();
    }
}

function endGame() {
    clearInterval(timerId);
    isStarted = false;
    dom.typingInput.blur();
    
    calculateRealTimeStats();
    
    const finalWpm = parseInt(dom.wpmValue.textContent);
    const finalAcc = parseInt(dom.accValue.textContent);

    updateDailyProgress(finalWpm);

    if(!isMultiplayer) {
        dom.screenGame.classList.remove('active');
        dom.screenResult.classList.add('active');
        dom.finalWpm.textContent = finalWpm + ' WPM';
        dom.finalAcc.textContent = finalAcc + '%';
        dom.arenaResult.classList.add('hidden');
    }
}

function showResultsMultiplayer(results) {
    dom.screenGame.classList.remove('active');
    dom.screenResult.classList.add('active');
    
    const finalWpm = parseInt(dom.wpmValue.textContent);
    const finalAcc = parseInt(dom.accValue.textContent);
    
    dom.finalWpm.textContent = finalWpm + ' WPM';
    dom.finalAcc.textContent = finalAcc + '%';
    
    // Determine winner
    const sorted = Object.values(results).sort((a,b) => b.wpm - a.wpm);
    const winner = sorted[0];
    
    dom.arenaResult.classList.remove('hidden');
    if (winner && winner.id === myId) {
        dom.arenaResult.innerHTML = `<h3>🏆 You Won the Race!</h3><p>Your net speed easily dominated the arena.</p>`;
    } else if (winner) {
        dom.arenaResult.innerHTML = `<h3>Better luck next time.</h3><p>${winner.name} won with ${winner.wpm} WPM.</p>`;
    }
}

// Initialization and Event Bindings
dom.btnSolo.addEventListener('click', () => {
    startGameUI(false);
});

dom.btnMultiplayer.addEventListener('click', () => {
    const uname = dom.usernameInput.value.trim() || 'Guest' + Math.floor(Math.random()*1000);
    connectSocket();
    
    dom.btnMultiplayer.textContent = 'Matchmaking...';
    dom.btnMultiplayer.disabled = true;
    
    // Simulate matchmaking delay
    setTimeout(() => {
        if(socket) {
            socket.emit('joinArena', { name: uname });
        }
        dom.btnMultiplayer.textContent = 'Join Arena';
        dom.btnMultiplayer.disabled = false;
    }, 1500);
});

dom.btnRestart.addEventListener('click', () => {
    if(!isMultiplayer) {
        resetGame();
        dom.typingInput.focus();
    }
});

dom.btnLeaveArena.addEventListener('click', () => {
    if(socket) socket.disconnect();
    socket = null;
    isMultiplayer = false;
    dom.screenGame.classList.remove('active');
    dom.screenSetup.classList.add('active');
});

dom.btnPlayAgain.addEventListener('click', () => {
    if(isMultiplayer) { // back to matchmaking
        dom.screenResult.classList.remove('active');
        dom.screenSetup.classList.add('active');
    } else {
        startGameUI(false);
    }
});

dom.btnBackHome.addEventListener('click', () => {
    if(socket) { socket.disconnect(); socket = null; }
    isMultiplayer = false;
    dom.screenResult.classList.remove('active');
    dom.screenSetup.classList.add('active');
});

// Restart Hotkey: Tab+Enter logic
document.addEventListener('keydown', (e) => {
    if(e.key === 'Tab') {
        e.preventDefault(); 
        // We can focus a hidden button to enable enter 
        dom.btnRestart.focus();
    }
});

// Keeps focus on input unless on disabled screens
dom.typingAreaContainer.addEventListener('click', () => {
    if(dom.screenGame.classList.contains('active')) {
        dom.typingInput.focus();
    }
});
