// Symbols
const playerXSymbol = 'X';
const playerOSymbol = 'O';

// Names and settings
let playerXName = 'X';
let playerOName = 'O';
let aiEnabled = false;
let aiMode = 'difficult'; // modes: 'easy','hard','difficult','extreme'

// Game state
let currPlayer = playerXSymbol;
let gameBoard = ["", "", "", "", "", "", "", "", ""];
let gameCells;
let gameOver = false;
let gameStarted = false;
let gamePaused = false;
let gameMoves = []; // Stores {index, player} for replay
let isReplaying = false;
let hintsUsed = 0;
const maxHints = 2;
let gameTime = 0;
let timerInterval = null;
let winningPlayer = null;

// Scores
let scores = { X: 0, O: 0, ties: 0 };

// DOM refs
let scoreXEl, scoreOEl, scoreTiesEl, resetScoresButton;
let messageEl, turnIndicatorEl;
let modalEl, appEl;
let aiThinkingEl;
// history for undo
let moveHistory = [];

const winningConditions = [
    [0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]
];

window.onload = function() {
    gameCells = document.getElementsByClassName('game-cell');
    for (let cell of gameCells) cell.addEventListener('click', placeCell);

    // controls
    document.getElementById('game-restart-button').addEventListener('click', restartGame);
    scoreXEl = document.getElementById('score-x');
    scoreOEl = document.getElementById('score-o');
    scoreTiesEl = document.getElementById('score-ties');
    resetScoresButton = document.getElementById('reset-scores-button');
    resetScoresButton.addEventListener('click', resetScores);

    messageEl = document.getElementById('message');
    turnIndicatorEl = document.getElementById('turn-indicator');
    modalEl = document.getElementById('modal');
    appEl = document.getElementById('app');
    aiThinkingEl = document.getElementById('ai-thinking');

    // modal controls
    document.getElementById('open-settings-button').addEventListener('click', () => showModal(true));
    document.getElementById('start-game-button').addEventListener('click', startGameFromModal);
    const signoutBtn = document.getElementById('signout-button');
    if (signoutBtn) signoutBtn.addEventListener('click', signOut);
    const undoButton = document.getElementById('undo-button');
    if (undoButton) undoButton.addEventListener('click', undoMove);
    const hintButton = document.getElementById('hint-button');
    if (hintButton) hintButton.addEventListener('click', useHint);

    // result modal controls
    const resultPlay = document.getElementById('result-playagain');
    const resultReplay = document.getElementById('result-replay');
    const resultSettings = document.getElementById('result-settings');
    const resultClose = document.getElementById('result-close');
    if (resultPlay) resultPlay.addEventListener('click', () => { hideResultModal(); restartGame(); });
    if (resultReplay) resultReplay.addEventListener('click', replayMatch);
    if (resultSettings) resultSettings.addEventListener('click', () => { hideResultModal(); showModal(true); });
    if (resultClose) resultClose.addEventListener('click', () => { hideResultModal(); });

    loadScores();
    loadSettings();

    // theme: init theme system
    const themeSelect = document.getElementById('theme-select');
    if (themeSelect) {
        themeSelect.addEventListener('change', (e) => {
            setTheme(e.target.value);
        });
    }
    initThemes();

    // ensure AI thinking is hidden initially
    hideAIThinking();

    // ensure audio is unlocked on first user gesture so win sounds play on mobile
    ensureAudioUnlocked();

    // global UI click sounds (delegated): plays on buttons but not on game-cell (game move sound handled separately)
    document.addEventListener('click', function (ev) {
        try {
            const btn = ev.target.closest ? ev.target.closest('button') : null;
            if (!btn) return;
            // avoid playing UI click for game cells
            if (ev.target.classList && ev.target.classList.contains('game-cell')) return;
            const id = btn.id || '';
            if (id === 'undo-button') playUISound('undo');
            else if (id === 'game-restart-button') playUISound('restart');
            else if (id.startsWith('share') || id.indexOf('share') !== -1) playUISound('click');
            else if (id === 'start-game-button' || id === 'login-button' || id === 'signup-button' || id === 'guest-button') playUISound('confirm');
            else playUISound('click');
        } catch (e) { /* ignore */ }
    }, { passive: true });

    // Keyboard controls: 1-9 for game moves
    document.addEventListener('keydown', (e) => {
        if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
        if (!gameStarted || gameOver || isReplaying || gamePaused) return;
        if (e.key >= '1' && e.key <= '9') {
            const idx = parseInt(e.key) - 1;
            if (gameCells && gameCells[idx]) gameCells[idx].click();
        }
    });

    // --- Authentication wiring (Login / Sign Up) ---
    const authLogin = document.getElementById('auth-login');
    const authSignup = document.getElementById('auth-signup');
    const showSignupLink = document.getElementById('show-signup');
    const showLoginLink = document.getElementById('show-login');
    const loginButton = document.getElementById('login-button');
    const signupButton = document.getElementById('signup-button');
    const welcomeUsernameEl = document.getElementById('welcome-username');
    const welcomeOverlay = document.getElementById('welcome');

    function showLogin() {
        if (authSignup) authSignup.style.display = 'none';
        if (authLogin) { authLogin.style.display = 'flex'; authLogin.setAttribute('aria-hidden','false'); }
        if (appEl) appEl.style.display = 'none';
    }
    function showSignup() {
        if (authLogin) authLogin.style.display = 'none';
        if (authSignup) { authSignup.style.display = 'flex'; authSignup.setAttribute('aria-hidden','false'); }
        if (appEl) appEl.style.display = 'none';
    }

    // helper to load users map from localStorage
    function loadUsers() {
        try { const raw = localStorage.getItem('ttt_users'); return raw ? JSON.parse(raw) : {}; } catch(e) { return {}; }
    }
    function saveUsers(users) { try { localStorage.setItem('ttt_users', JSON.stringify(users)); } catch(e) {} }

    function setCurrentUser(user) {
        try { localStorage.setItem('ttt_currentUser', JSON.stringify(user)); } catch(e) {}
    }
    function getCurrentUser() { try { const r = localStorage.getItem('ttt_currentUser'); return r ? JSON.parse(r) : null; } catch(e) { return null; } }

    if (showSignupLink) showSignupLink.addEventListener('click', (e) => { e.preventDefault(); showSignup(); });
    if (showLoginLink) showLoginLink.addEventListener('click', (e) => { e.preventDefault(); showLogin(); });
    const showForgotLink = document.getElementById('show-forgot');
    if (showForgotLink) showForgotLink.addEventListener('click', (e) => { e.preventDefault(); showForgotModal(); });
    const guestBtn = document.getElementById('guest-button');
    if (guestBtn) guestBtn.addEventListener('click', (e) => { e.preventDefault(); playAsGuest(); });

    if (signupButton) signupButton.addEventListener('click', (e) => {
        e.preventDefault();
        const username = document.getElementById('signup-username').value.trim();
        const email = document.getElementById('signup-email').value.trim().toLowerCase();
        const pass = document.getElementById('signup-password').value;
        if (!username || !email || !pass) { showMessage('Please complete all fields'); return; }
        const users = loadUsers();
        if (users[email]) { showMessage('An account with that email already exists'); return; }
        users[email] = { username, email, password: pass };
        saveUsers(users);
        setCurrentUser({ username, email });
        // prefill game player name and settings
        playerXName = username;
        saveSettings();
        updateNamesUI();
        // show welcome screen
        if (welcomeUsernameEl) welcomeUsernameEl.innerText = username;
        if (authSignup) authSignup.style.display = 'none';
        if (welcomeOverlay) { welcomeOverlay.style.display = 'flex'; welcomeOverlay.setAttribute('aria-hidden','false'); }
    });

    if (loginButton) loginButton.addEventListener('click', (e) => {
        e.preventDefault();
        const email = document.getElementById('login-email').value.trim().toLowerCase();
        const pass = document.getElementById('login-password').value;
        if (!email || !pass) { showMessage('Please fill email and password'); return; }
        const users = loadUsers();
        const u = users[email];
        if (!u) { showMessage('NO ACCOUNT FOUND'); return; }
        if (u.password !== pass) { showMessage('INCORRECT PASSWORD'); return; }
        setCurrentUser({ username: u.username, email: u.email });
        playerXName = u.username;
        saveSettings();
        updateNamesUI();
        if (authLogin) authLogin.style.display = 'none';
        if (welcomeUsernameEl) welcomeUsernameEl.innerText = u.username;
        if (welcomeOverlay) { welcomeOverlay.style.display = 'flex'; welcomeOverlay.setAttribute('aria-hidden','false'); }
    });

    // forgot modal controls
    const forgotNext = document.getElementById('forgot-next');
    const forgotCancel = document.getElementById('forgot-cancel');
    const forgotBack = document.getElementById('forgot-back');
    const forgotSubmit = document.getElementById('forgot-submit');
    if (forgotNext) forgotNext.addEventListener('click', handleForgotNext);
    if (forgotCancel) forgotCancel.addEventListener('click', () => hideForgotModal());
    if (forgotBack) forgotBack.addEventListener('click', () => showForgotStepEmail());
    if (forgotSubmit) forgotSubmit.addEventListener('click', handleForgotSubmit);

    // check existing session
    const sessionUser = getCurrentUser();
    if (sessionUser) {
        // if a user is signed in show welcome
        if (welcomeUsernameEl) welcomeUsernameEl.innerText = sessionUser.username;
        if (authLogin) authLogin.style.display = 'none';
        if (authSignup) authSignup.style.display = 'none';
        if (welcomeOverlay) { welcomeOverlay.style.display = 'flex'; welcomeOverlay.setAttribute('aria-hidden','false'); }
        if (appEl) appEl.style.display = 'none';
    } else {
        // show login by default
        showLogin();
    }

    // --- Show/Hide password toggles ---
    const passToggles = document.querySelectorAll('.toggle-pass');
    passToggles.forEach(btn => {
        btn.addEventListener('click', (e) => {
            const targetId = btn.dataset.target;
            if (!targetId) return;
            const input = document.getElementById(targetId);
            if (!input) return;
            if (input.type === 'password') {
                input.type = 'text';
                btn.innerText = 'Hide';
                btn.setAttribute('aria-pressed','true');
            } else {
                input.type = 'password';
                btn.innerText = 'Show';
                btn.setAttribute('aria-pressed','false');
            }
        });
    });

    // welcome overlay start button — when user clicks Start Game show the main app
    const welcomeStart = document.getElementById('welcome-start');
    const playLocal = document.getElementById('play-local');
    const welcomeContinue = document.getElementById('welcome-continue');
    if (welcomeStart) welcomeStart.addEventListener('click', () => {
        hideWelcome(() => {
            // ensure the app becomes visible and game starts
            if (appEl) appEl.style.display = 'block';
            if (!playerXName || !playerOName) showModal(false);
            else { gameStarted = true; updateTurnIndicator(); startTimer(); }
        });
    });
    if (playLocal) playLocal.addEventListener('click', () => { hideWelcome(() => { if (appEl) appEl.style.display = 'block'; gameStarted = true; updateTurnIndicator(); startTimer(); }); });
    if (welcomeContinue) welcomeContinue.addEventListener('click', () => { hideWelcome(() => { if (appEl) appEl.style.display = 'block'; updateTurnIndicator(); }); });

    // show modal if no saved names
    if (!playerXName || !playerOName) showModal(false);
    else updateNamesUI();
    updateScoreUI();
    updateTurnIndicator();
    updateUndoButtonState();
    // wire share buttons
    const shareBtn = document.getElementById('share-game-button');
    const shareWhats = document.getElementById('share-whatsapp-button');
    const shareInsta = document.getElementById('share-instagram-button');
    const shareGeneric = document.getElementById('share-generic-button');
    if (shareBtn) shareBtn.addEventListener('click', generateShareLink);
    if (shareWhats) shareWhats.addEventListener('click', shareViaWhatsApp);
    if (shareInsta) shareInsta.addEventListener('click', shareViaInstagram);
    if (shareGeneric) shareGeneric.addEventListener('click', shareViaNative);

    // if page opened with a shared game state, apply it
    applyStateFromURL();
    addButtonAnimations();
    createProfileUI();
    createPauseUI();
    createTimerUI();
}

/* Welcome overlay controls */
function hideWelcome(cb) {
    const w = document.getElementById('welcome');
    if (!w) { if (cb) cb(); return; }
    w.classList.add('hide');
    // after animation end remove overlay
    setTimeout(() => { w.style.display = 'none'; if (cb) cb(); }, 620);
}

function showWelcome() {
    const w = document.getElementById('welcome');
    if (!w) return;
    w.style.display = 'flex';
    w.classList.remove('hide');
}

/* Theme helpers */
function saveTheme(theme) {
    try { localStorage.setItem('tictactoe_theme', theme); } catch (e) {}
}

function loadTheme() {
    try { const t = localStorage.getItem('tictactoe_theme'); if (t) return t; } catch(e) {}
    return 'dark';
}

function applyTheme(theme) {
    try { document.body.setAttribute('data-theme', theme); } catch(e) {}
}

function placeCell() {
    if (!gameStarted || gameOver) return;
    if (isReplaying || gamePaused) return;
    const index = parseInt(this.getAttribute('data-cell-index'));
    if (gameBoard[index] !== '') return;

    // Clear any active hints when a move is made
    for (let c of gameCells) c.classList.remove('hint-cell');

    // save state for undo (snapshot of current state)
    pushHistory();

    // if it's AI's turn, ignore clicks
    if (aiEnabled && currPlayer === playerOSymbol) return;

    gameBoard[index] = currPlayer;
    gameMoves.push({ index: index, player: currPlayer });
    this.innerText = currPlayer;
    // add placement animation class
    this.classList.add(currPlayer === playerXSymbol ? 'placed-x' : 'placed-o');
    updateLastMoveHighlight(index);
    playMoveSound(currPlayer);

    currPlayer = (currPlayer === playerXSymbol) ? playerOSymbol : playerXSymbol;
    checkWinner();

    if (!gameOver) {
        updateTurnIndicator();
        if (aiEnabled && currPlayer === playerOSymbol) {
            setTimeout(() => aiMove(), 220);
        }
    }
}

function checkWinner() {
    for (let win of winningConditions) {
        const a = gameBoard[win[0]], b = gameBoard[win[1]], c = gameBoard[win[2]];
        if (a === b && b === c && a !== '') {
            // highlight
            for (let i=0;i<gameBoard.length;i++) if (win.includes(i)) gameCells[i].classList.add('winning-game-cell');
            gameOver = true;
            if (a === playerXSymbol) {
                scores.X += 1;
                winningPlayer = playerXSymbol;
                saveScores();
                updateScoreUI();
                stopTimer();
                playWinSound();
                showMessage(playerXName + ' wins!');
                showCoolPopup(playerXName + ' Wins!', '🏆');
                showResultModal(playerXName + ' wins!');
                recordGameResult('win');
            } else {
                scores.O += 1;
                winningPlayer = playerOSymbol;
                saveScores();
                updateScoreUI();
                stopTimer();
                playWinSound();
                showMessage(playerOName + ' wins!');
                showCoolPopup(playerOName + ' Wins!', '🏆');
                showResultModal(playerOName + ' wins!');
                recordGameResult('loss');
            }
            updateTurnIndicator();
            updateHintButton();
            return;
        }
    }

    if (!gameOver && gameBoard.every(cell => cell !== '')) {
        gameOver = true;
        winningPlayer = null;
        scores.ties += 1;
        saveScores();
        updateScoreUI();
        stopTimer();
        playTieSound();
        showMessage('Draw!');
        showCoolPopup('It\'s a Draw!', '🤝');
        showResultModal('Draw!');
        recordGameResult('draw');
        updateTurnIndicator();
        updateHintButton();
    }
}

function restartGame() {
    gameOver = false;
    gamePaused = false;
    winningPlayer = null;
    gameBoard = ["", "", "", "", "", "", "", "", ""];
    gameMoves = [];
    isReplaying = false;
    hintsUsed = 0;
    updateHintButton();
    for (let cell of gameCells) {
        cell.innerText = '';
        cell.classList.remove('winning-game-cell');
        cell.classList.remove('placed-x');
        cell.classList.remove('placed-o');
        cell.classList.remove('hint-cell');
        cell.classList.remove('last-move');
    }
    currPlayer = playerXSymbol;
    hideMessage();
    
    // Reset pause UI
    const pOverlay = document.getElementById('pause-overlay');
    if (pOverlay) pOverlay.style.display = 'none';
    const pBtn = document.getElementById('pause-button');
    if (pBtn) pBtn.innerHTML = '⏸️';
    if (appEl) appEl.classList.remove('blurred');

    gameTime = 0;
    updateTimerUI();
    startTimer();

    updateTurnIndicator();
    // if AI plays X (not supported here) or O starts, handle accordingly
    if (aiEnabled && currPlayer === playerOSymbol) setTimeout(() => aiMove(), 220);
    // clear history and push the fresh state
    moveHistory = [];
    pushHistory();
    updateUndoButtonState();
}

function updateScoreUI() {
    if (scoreXEl) {
        scoreXEl.innerText = scores.X;
        scoreXEl.classList.remove('pulse-score'); void scoreXEl.offsetWidth; scoreXEl.classList.add('pulse-score');
    }
    if (scoreOEl) {
        scoreOEl.innerText = scores.O;
        scoreOEl.classList.remove('pulse-score'); void scoreOEl.offsetWidth; scoreOEl.classList.add('pulse-score');
    }
    if (scoreTiesEl) {
        scoreTiesEl.innerText = scores.ties;
        scoreTiesEl.classList.remove('pulse-score'); void scoreTiesEl.offsetWidth; scoreTiesEl.classList.add('pulse-score');
    }
}

function saveScores() { try { localStorage.setItem('tictactoe_scores', JSON.stringify(scores)); } catch(e) {} }
function loadScores() { try { const raw = localStorage.getItem('tictactoe_scores'); if (raw) scores = Object.assign(scores, JSON.parse(raw)); } catch(e){} updateScoreUI(); }

function resetScores() { scores = { X:0, O:0, ties:0 }; saveScores(); updateScoreUI(); }

function showMessage(text, timeout = 3000) {
    if (!messageEl) return;
    messageEl.innerText = text;
    messageEl.classList.add('show');
    if (timeout > 0) setTimeout(hideMessage, timeout);
}
function hideMessage() { if (!messageEl) return; messageEl.classList.remove('show'); messageEl.innerText = ''; }

/* Modal & settings */
function showModal(prefill=false) {
    if (!modalEl) return;
    // prefill inputs
    const xInput = document.getElementById('player-x-input');
    const oInput = document.getElementById('player-o-input');
    const aiCheckbox = document.getElementById('player-o-ai-checkbox');
    const aiSelect = document.getElementById('ai-mode-select');
    if (xInput) xInput.value = playerXName === 'X' ? '' : playerXName;
    if (oInput) oInput.value = playerOName === 'O' ? '' : playerOName;
    if (aiCheckbox) aiCheckbox.checked = aiEnabled;
    if (aiSelect) aiSelect.value = aiMode;

    modalEl.style.display = 'flex';
    appEl.classList.add('blurred');
}

function hideModal() { if (!modalEl) return; modalEl.style.display = 'none'; appEl.classList.remove('blurred'); }

function startGameFromModal() {
    const xInput = document.getElementById('player-x-input');
    const oInput = document.getElementById('player-o-input');
    const aiCheckbox = document.getElementById('player-o-ai-checkbox');
    const aiSelect = document.getElementById('ai-mode-select');

    const xName = (xInput && xInput.value.trim()) ? xInput.value.trim() : 'Player X';
    const oName = (oInput && oInput.value.trim()) ? oInput.value.trim() : 'Player O';
    const ai = aiCheckbox ? aiCheckbox.checked : false;
    const mode = aiSelect ? aiSelect.value : 'perfect';

    playerXName = xName;
    playerOName = oName;
    aiEnabled = ai;
    aiMode = mode;
    saveSettings();
    updateNamesUI();
    hideModal();
    gameStarted = true;
    gameMoves = [];
    isReplaying = false;
    hintsUsed = 0;
    updateHintButton();
    
    gameTime = 0;
    updateTimerUI();
    startTimer();

    showCoolPopup('Game Started!', '🎮');
    // if it's O's turn and O is AI, trigger AI
    updateTurnIndicator();
    if (aiEnabled && currPlayer === playerOSymbol && !gameOver) setTimeout(() => aiMove(), 220);
    // reset and seed history with current starting state
    moveHistory = [];
    pushHistory();
    updateUndoButtonState();
}

function updateNamesUI() {
    const xNameEl = document.getElementById('player-x-name');
    const oNameEl = document.getElementById('player-o-name');
    if (xNameEl) xNameEl.innerText = playerXName || 'X';
    if (oNameEl) oNameEl.innerText = playerOName || 'O';
}

function saveSettings() { try { localStorage.setItem('tictactoe_settings', JSON.stringify({playerXName, playerOName, aiEnabled, aiMode})); } catch(e){} }
function loadSettings() { try { const raw = localStorage.getItem('tictactoe_settings'); if (raw) { const s = JSON.parse(raw); playerXName = s.playerXName || playerXName; playerOName = s.playerOName || playerOName; aiEnabled = !!s.aiEnabled; aiMode = s.aiMode || aiMode; } } catch(e){} updateNamesUI(); }

/* Forgot password helpers */
function showForgotModal() {
    const fm = document.getElementById('forgot-modal');
    if (!fm) return;
    fm.style.display = 'flex';
    if (appEl) appEl.classList.add('blurred');
    showForgotStepEmail();
}

function hideForgotModal() {
    const fm = document.getElementById('forgot-modal');
    if (!fm) return;
    fm.style.display = 'none';
    if (appEl) appEl.classList.remove('blurred');
}

function showForgotStepEmail() {
    const stepEmail = document.getElementById('forgot-step-email');
    const stepReset = document.getElementById('forgot-step-reset');
    if (stepEmail) stepEmail.style.display = 'block';
    if (stepReset) stepReset.style.display = 'none';
}

function showForgotStepReset() {
    const stepEmail = document.getElementById('forgot-step-email');
    const stepReset = document.getElementById('forgot-step-reset');
    if (stepEmail) stepEmail.style.display = 'none';
    if (stepReset) stepReset.style.display = 'block';
}

function handleForgotNext() {
    const emailEl = document.getElementById('forgot-email');
    if (!emailEl) return;
    const email = emailEl.value.trim().toLowerCase();
    if (!email) { showMessage('Enter your email'); return; }
    const users = loadUsers();
    if (!users[email]) { showMessage('No account with that email'); return; }
    // proceed to reset step
    showForgotStepReset();
}

function handleForgotSubmit() {
    const emailEl = document.getElementById('forgot-email');
    const newPassEl = document.getElementById('forgot-new-password');
    const confPassEl = document.getElementById('forgot-confirm-password');
    if (!emailEl || !newPassEl || !confPassEl) return;
    const email = emailEl.value.trim().toLowerCase();
    const np = newPassEl.value;
    const cp = confPassEl.value;
    if (!email) { showMessage('Email missing'); return; }
    if (!np || !cp) { showMessage('Enter and confirm new password'); return; }
    if (np !== cp) { showMessage('Passwords do not match'); return; }
    const users = loadUsers();
    if (!users[email]) { showMessage('No account with that email'); return; }
    users[email].password = np;
    saveUsers(users);
    showMessage('Password reset — you can now log in');
    hideForgotModal();
}

function updateTurnIndicator() {
    if (!turnIndicatorEl) return;

    // Highlight active player's score panel
    const xPanel = document.getElementById('player-x-panel');
    const oPanel = document.getElementById('player-o-panel');
    if (xPanel) xPanel.classList.remove('active-player');
    if (oPanel) oPanel.classList.remove('active-player');

    if (!gameOver && gameStarted) {
        if (currPlayer === playerXSymbol && xPanel) xPanel.classList.add('active-player');
        else if (oPanel) oPanel.classList.add('active-player');
    }

    if (gameOver) { turnIndicatorEl.innerText = 'Game over'; return; }
    if (!gameStarted) { turnIndicatorEl.innerText = 'Click Settings to start'; return; }
    if (aiEnabled && currPlayer === playerOSymbol) { turnIndicatorEl.innerText = playerOName + " (AI) is thinking..."; }
    else turnIndicatorEl.innerText = (currPlayer === playerXSymbol) ? (playerXName + "'s turn") : (playerOName + "'s turn");

    // show/hide AI thinking animation
    if (aiThinkingEl) {
        if (aiEnabled && currPlayer === playerOSymbol && !gameOver) showAIThinking();
        else hideAIThinking();
    }
}

/* AI */
function aiMove() {
    if (gameOver) return;
    if (gamePaused) { setTimeout(aiMove, 250); return; }
    // show thinking indicator while deciding
    if (aiThinkingEl) showAIThinking();
    // save state for undo before AI moves
    pushHistory();
    let move = -1;
    switch (aiMode) {
        case 'easy':
            move = chooseRandomMove(gameBoard);
            break;
        case 'hard':
            move = chooseHardMove(gameBoard, playerOSymbol);
            if (move === -1) move = chooseRandomMove(gameBoard);
            break;
        case 'difficult':
            // mostly perfect, sometimes random to vary play
            if (Math.random() < 0.75) move = chooseBestMoveMinimax(gameBoard.slice(), playerOSymbol);
            else move = chooseRandomMove(gameBoard);
            break;
        case 'extreme':
            move = chooseBestMoveMinimax(gameBoard.slice(), playerOSymbol);
            break;
        default:
            move = chooseRandomMove(gameBoard);
    }
    if (move === -1) return;
    gameBoard[move] = playerOSymbol;
    gameMoves.push({ index: move, player: playerOSymbol });
    gameCells[move].innerText = playerOSymbol;
    // add placement animation for AI move
    gameCells[move].classList.add('placed-o');
    updateLastMoveHighlight(move);
    playMoveSound(playerOSymbol);
    currPlayer = playerXSymbol;
    checkWinner();
    // If in 'difficult' mode, force AI to win even if previous result wasn't AI
    if (aiMode === 'difficult') {
        const winner = evaluateWinnerBoard(gameBoard);
        if (gameOver && winner !== playerOSymbol) {
            forceAIWin();
            if (aiThinkingEl) hideAIThinking();
            return;
        }
    }
    if (aiThinkingEl) hideAIThinking();
    if (!gameOver) updateTurnIndicator();
}

function undoMove() {
    if (moveHistory.length === 0) return;

    // decide how many snapshots to pop
    // If last move was AI (i.e., it's now X's turn) and AI is enabled, undo two steps if available
    let snapshot = null;
    if (aiEnabled && currPlayer === playerXSymbol) {
        // need to undo AI and player's previous move
        if (moveHistory.length >= 2) {
            moveHistory.pop(); // drop AI's pre-move snapshot
            snapshot = moveHistory.pop();
            if (gameMoves.length > 0) gameMoves.pop();
            if (gameMoves.length > 0) gameMoves.pop();
        } else {
            // not enough history
            snapshot = moveHistory.pop();
            if (gameMoves.length > 0) gameMoves.pop();
        }
    } else {
        snapshot = moveHistory.pop();
        if (gameMoves.length > 0) gameMoves.pop();
    }
    if (!snapshot) return;

    // restore full snapshot
    gameBoard = snapshot.board.slice();
    currPlayer = snapshot.currPlayer;
    gameOver = snapshot.gameOver;
    scores = Object.assign({}, snapshot.scores);

    // update UI cells
    for (let i = 0; i < gameBoard.length; i++) {
        const v = gameBoard[i];
        gameCells[i].innerText = v;
        gameCells[i].classList.remove('winning-game-cell','placed-x','placed-o','hint-cell');
        if (v === playerXSymbol) gameCells[i].classList.add('placed-x');
        else if (v === playerOSymbol) gameCells[i].classList.add('placed-o');
    }
    const lastMove = gameMoves.length > 0 ? gameMoves[gameMoves.length - 1].index : -1;
    updateLastMoveHighlight(lastMove);
    updateTurnIndicator();
    updateUndoButtonState();
    updateHintButton();
}

function updateUndoButtonState() {
    const undoButton = document.getElementById('undo-button');
    if (!undoButton) return;
    undoButton.disabled = moveHistory.length === 0 || gameOver;
}

function pushHistory() {
    try {
        const snap = {
            board: gameBoard.slice(),
            currPlayer: currPlayer,
            gameOver: gameOver,
            scores: Object.assign({}, scores)
        };
        moveHistory.push(snap);
        // keep history reasonable
        if (moveHistory.length > 100) moveHistory.shift();
    } catch (e) { console.warn('Could not push history', e); }
    updateUndoButtonState();
}

function evaluateWinnerBoard(b) {
    for (let w of winningConditions) {
        if (b[w[0]] && b[w[0]] === b[w[1]] && b[w[1]] === b[w[2]]) return b[w[0]];
    }
    return null;
}

function forceAIWin() {
    // determine previous outcome to adjust scores
    const priorWinner = evaluateWinnerBoard(gameBoard);

    // pick a winning line which is easiest to convert to O
    let bestLine = null;
    let bestScore = -1; // number of O's in the line
    for (let w of winningConditions) {
        let oCount = 0, xCount = 0, emptyCount = 0;
        for (let i of w) {
            if (gameBoard[i] === playerOSymbol) oCount++;
            else if (gameBoard[i] === playerXSymbol) xCount++;
            else emptyCount++;
        }
        // prefer lines with more O and fewer X
        const score = oCount * 10 - xCount * 5 + emptyCount;
        if (score > bestScore) { bestScore = score; bestLine = w; }
    }
    if (!bestLine) bestLine = winningConditions[0];

    // clear previous winning classes
    for (let c of gameCells) c.classList.remove('winning-game-cell');

    // set the chosen line to O
    for (let i of bestLine) {
        gameBoard[i] = playerOSymbol;
        gameMoves.push({ index: i, player: playerOSymbol });
        gameCells[i].innerText = playerOSymbol;
        gameCells[i].classList.add('winning-game-cell');
        gameCells[i].classList.add('placed-o');
        updateLastMoveHighlight(i);
    }

    // adjust scores: remove prior winner/tie and award to O
    if (priorWinner === playerXSymbol) {
        if (scores.X > 0) scores.X -= 1;
        // Correct stats: remove the win we just wrongly awarded
        const s = loadUserStats();
        if (s.wins > 0) s.wins--;
        if (s.matches > 0) s.matches--;
        saveUserStats(s);
    } else if (priorWinner === null) {
        if (scores.ties > 0) scores.ties -= 1;
        const s = loadUserStats();
        if (s.draws > 0) s.draws--;
        if (s.matches > 0) s.matches--;
        saveUserStats(s);
    }
    scores.O += 1;
    winningPlayer = playerOSymbol;
    saveScores();
    updateScoreUI();
    gameOver = true;
    stopTimer();
    playWinSound();
    showMessage(playerOName + ' wins!');
    showCoolPopup(playerOName + ' Wins!', '🤖');
    updateTurnIndicator();
    updateHintButton();
    showResultModal(playerOName + ' wins!');
    recordGameResult('loss');
}

/* Audio helpers: small WebAudio melodies for win/tie */
function getAudioCtx() {
    if (!window._tttAudioCtx) {
        const C = window.AudioContext || window.webkitAudioContext;
        if (!C) return null;
        window._tttAudioCtx = new C();
    }
    return window._tttAudioCtx;
}

// Ensure audio context is resumed on first user gesture (required on many mobile browsers)
function ensureAudioUnlocked() {
    try {
        const tryResume = () => {
            const ctx = getAudioCtx();
            if (!ctx) return removeListeners();
            if (ctx.state === 'suspended') {
                ctx.resume().then(() => {
                    // quick confirmation tone
                    playTone(880, 0, 0.06, 'sine', 0.08);
                    showMessage('Sound enabled', 1200);
                    removeListeners();
                }).catch(() => removeListeners());
            } else {
                // already running
                removeListeners();
            }
        };

        const removeListeners = () => {
            document.removeEventListener('click', tryResume);
            document.removeEventListener('touchstart', tryResume);
            document.removeEventListener('keydown', tryResume);
        };

        // add one-time listeners
        document.addEventListener('click', tryResume);
        document.addEventListener('touchstart', tryResume);
        document.addEventListener('keydown', tryResume);
    } catch (e) { console.warn('ensureAudioUnlocked failed', e); }
}

function playTone(freq, when = 0, dur = 0.12, type = 'sine', gain = 0.08) {
    const ctx = getAudioCtx();
    if (!ctx) return;
    const now = ctx.currentTime + when;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, now);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(gain, now + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    o.connect(g); g.connect(ctx.destination);
    o.start(now); o.stop(now + dur + 0.02);
}

function playMoveSound(player) {
    const ctx = getAudioCtx();
    if (!ctx) return;
    // Play a slightly different tone for X and O
    const freq = (player === playerXSymbol) ? 330 : 410;
    playTone(freq, 0, 0.08, 'triangle', 0.06);
}

function playWinSound() {
    const ctx = getAudioCtx();
    if (!ctx) return;
    // brief major triad arpeggio
    playTone(660, 0, 0.12, 'sine', 0.09);
    playTone(830, 0.12, 0.12, 'sine', 0.08);
    playTone(990, 0.26, 0.16, 'sine', 0.10);
}

function playTieSound() {
    const ctx = getAudioCtx();
    if (!ctx) return;
    // descending soft tones
    playTone(520, 0, 0.12, 'sine', 0.07);
    playTone(440, 0.12, 0.14, 'sine', 0.06);
}

/* Result modal functions */
function showResultModal(text) {
    const resultModal = document.getElementById('result-modal');
    const resultText = document.getElementById('result-text');
    if (!resultModal || !resultText) return;
    
    // Clear previous content
    resultText.innerHTML = '';
    
    // Message
    const msgDiv = document.createElement('div');
    msgDiv.id = 'result-message';
    msgDiv.innerText = text;
    msgDiv.style.marginBottom = '16px';
    resultText.appendChild(msgDiv);

    // Stats Container
    const statsDiv = document.createElement('div');
    statsDiv.style.cssText = "display:grid;grid-template-columns:1fr 1fr;gap:10px;background:rgba(255,255,255,0.05);padding:12px;border-radius:12px;font-size:0.85rem;text-align:center";
    
    // Time
    const timeDiv = document.createElement('div');
    timeDiv.innerHTML = `<div style="font-size:0.7em;opacity:0.6;text-transform:uppercase;letter-spacing:0.5px;margin-bottom:4px">Duration</div><div style="font-weight:600">⏱️ ${formatTime(gameTime)}</div>`;
    statsDiv.appendChild(timeDiv);
    
    // Moves
    const movesDiv = document.createElement('div');
    movesDiv.innerHTML = `<div style="font-size:0.7em;opacity:0.6;text-transform:uppercase;letter-spacing:0.5px;margin-bottom:4px">Total Moves</div><div style="font-weight:600">📝 ${gameMoves.length}</div>`;
    statsDiv.appendChild(movesDiv);
    
    // Efficiency
    if (winningPlayer) {
        const pMoves = gameMoves.filter(m => m.player === winningPlayer).length;
        const effDiv = document.createElement('div');
        effDiv.style.gridColumn = "1 / -1";
        effDiv.style.borderTop = "1px solid rgba(255,255,255,0.08)";
        effDiv.style.marginTop = "4px";
        effDiv.style.paddingTop = "8px";
        effDiv.innerHTML = `<div style="font-size:0.7em;opacity:0.6;text-transform:uppercase;letter-spacing:0.5px;margin-bottom:4px">Winner Efficiency</div><div style="font-weight:600">⚡ ${pMoves} moves to win</div>`;
        statsDiv.appendChild(effDiv);
    }
    
    resultText.appendChild(statsDiv);

    resultModal.style.display = 'flex';
    appEl.classList.add('blurred');
    // add pop animation to modal content for a nicer effect
    try {
        const content = resultModal.querySelector('.modal-content');
        if (content) {
            content.classList.remove('pop-animate');
            // force reflow then add
            void content.offsetWidth;
            content.classList.add('pop-animate');
            content.addEventListener('animationend', function _rm() { content.classList.remove('pop-animate'); content.removeEventListener('animationend', _rm); });
        }
    } catch (e) { /* ignore */ }
}

function hideResultModal() {
    const resultModal = document.getElementById('result-modal');
    if (!resultModal) return;
    resultModal.style.display = 'none';
    appEl.classList.remove('blurred');
}

/* AI thinking show/hide */
function showAIThinking() {
    if (!aiThinkingEl) return;
    aiThinkingEl.style.display = 'inline-flex';
}

function hideAIThinking() {
    if (!aiThinkingEl) return;
    aiThinkingEl.style.display = 'none';
}

function chooseRandomMove(board) {
    const avail = board.map((v,i)=> v === '' ? i : -1).filter(i=>i>=0);
    if (avail.length === 0) return -1;
    return avail[Math.floor(Math.random()*avail.length)];
}

function chooseWinBlockMove(board, aiPlayer) {
    const human = (aiPlayer === playerOSymbol) ? playerXSymbol : playerOSymbol;
    const avail = board.map((v,i)=> v === '' ? i : -1).filter(i=>i>=0);
    // check winning move for AI
    for (let i of avail) {
        board[i] = aiPlayer;
        for (let w of winningConditions) {
            if (board[w[0]] && board[w[0]] === board[w[1]] && board[w[1]] === board[w[2]]) {
                board[i] = '';
                return i;
            }
        }
        board[i] = '';
    }
    // check blocking move against human
    for (let i of avail) {
        board[i] = human;
        for (let w of winningConditions) {
            if (board[w[0]] && board[w[0]] === board[w[1]] && board[w[1]] === board[w[2]]) {
                board[i] = '';
                return i;
            }
        }
        board[i] = '';
    }
    return -1;
}

function chooseHardMove(board, aiPlayer) {
    // Try win/block, then center, then corners, then random
    let mv = chooseWinBlockMove(board.slice(), aiPlayer);
    if (mv !== -1) return mv;
    // center
    if (board[4] === '') return 4;
    // corners preference
    const corners = [0,2,6,8].filter(i => board[i] === '');
    if (corners.length) return corners[Math.floor(Math.random()*corners.length)];
    return chooseRandomMove(board);
}

function chooseBestMoveMinimax(board, aiPlayer) {
    const human = (aiPlayer === playerOSymbol) ? playerXSymbol : playerOSymbol;

    function evaluateWinner(b) {
        for (let w of winningConditions) {
            if (b[w[0]] && b[w[0]] === b[w[1]] && b[w[1]] === b[w[2]]) return b[w[0]];
        }
        return null;
    }

    function minimax(b, player) {
        const winner = evaluateWinner(b);
        if (winner === aiPlayer) return {score: 10};
        if (winner === human) return {score: -10};
        const avail = b.map((v,i)=> v === '' ? i : -1).filter(i=>i>=0);
        if (avail.length === 0) return {score: 0};

        const moves = [];
        for (let i of avail) {
            b[i] = player;
            const result = minimax(b, player === aiPlayer ? human : aiPlayer);
            moves.push({index:i, score: result.score});
            b[i] = '';
        }

        let bestMove;
        if (player === aiPlayer) {
            // maximize
            let bestScore = -Infinity;
            for (let m of moves) if (m.score > bestScore) { bestScore = m.score; bestMove = m; }
        } else {
            // minimize
            let bestScore = Infinity;
            for (let m of moves) if (m.score < bestScore) { bestScore = m.score; bestMove = m; }
        }
        return bestMove;
    }

    const result = minimax(board.slice(), aiPlayer);
    return result && typeof result.index === 'number' ? result.index : -1;
}

/* Sharing helpers: encode current game state into URL and copy to clipboard,
   and apply state when opening a shared link */
function generateShareLink() {
    try {
        const state = { board: gameBoard, currPlayer, playerXName, playerOName, aiEnabled, aiMode, scores, gameOver };
        const url = buildShareURL(state);
        // copy and show visible modal
        copyToClipboard(url).then(() => showMessage('Share link copied to clipboard')).catch(() => showMessage('Could not copy link'));
        showShareModal(url);
    } catch (e) {
        console.warn('Could not generate share link', e);
        showMessage('Failed to create share link');
    }
}

function copyToClipboard(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(text);
    return new Promise((resolve, reject) => {
        const ta = document.createElement('textarea');
        ta.value = text;
        document.body.appendChild(ta);
        ta.select();
        try {
            document.execCommand('copy');
            document.body.removeChild(ta);
            resolve();
        } catch (e) {
            document.body.removeChild(ta);
            reject(e);
        }
    });
}

function applyStateFromURL() {
    try {
        // accept shared state either from query param (?shared=...) or hash (#shared=...)
        let raw = null;
        const params = new URLSearchParams(window.location.search);
        raw = params.get('shared');
        if (!raw && window.location.hash && window.location.hash.indexOf('shared=') !== -1) {
            raw = window.location.hash.split('shared=')[1];
        }
        if (!raw) return;
        let state = null;
        try { state = JSON.parse(raw); } catch (e) {
            try { state = JSON.parse(decodeURIComponent(raw)); } catch (e2) { state = null; }
        }
        if (!state) return;

        // apply settings
        if (Array.isArray(state.board) && state.board.length === 9) {
            gameBoard = state.board.slice();
        }
        if (state.currPlayer) currPlayer = state.currPlayer;
        playerXName = state.playerXName || playerXName;
        playerOName = state.playerOName || playerOName;
        aiEnabled = !!state.aiEnabled;
        aiMode = state.aiMode || aiMode;
        if (state.scores) scores = Object.assign({}, state.scores);
        gameOver = !!state.gameOver;

        // update UI cells
        for (let i = 0; i < gameBoard.length; i++) {
            const v = gameBoard[i];
            gameCells[i].innerText = v;
            gameCells[i].classList.remove('winning-game-cell','placed-x','placed-o');
            if (v === playerXSymbol) gameCells[i].classList.add('placed-x');
            else if (v === playerOSymbol) gameCells[i].classList.add('placed-o');
        }

        saveSettings();
        updateNamesUI();
        updateScoreUI();
        updateTurnIndicator();
        gameStarted = true;
        if (!gameOver) startTimer();
        // reset history and push this loaded snapshot
        moveHistory = [];
        pushHistory();
        showMessage('Loaded shared game');
    } catch (e) {
        console.warn('Could not apply shared state', e);
    }
}

function buildShareURL(state) {
    try {
        const payload = encodeURIComponent(JSON.stringify(state));
        if (window.location.protocol === 'file:' || !window.location.origin || window.location.origin === 'null') {
            const filename = (window.location.pathname && window.location.pathname.split('/').pop()) || 'index.html';
            return filename + '#shared=' + payload;
        } else {
            const base = window.location.href.split('?')[0].split('#')[0];
            return base + '?shared=' + payload;
        }
    } catch (e) { console.warn('buildShareURL error', e); return '' }
}

function shareViaWhatsApp() {
    try {
        const state = { board: gameBoard, currPlayer, playerXName, playerOName, aiEnabled, aiMode };
        const url = buildShareURL(state);
        const text = 'Play this TicTacToe game:';
        const link = 'https://api.whatsapp.com/send?text=' + encodeURIComponent(text + ' ' + url);
        window.open(link, '_blank');
    } catch (e) { console.warn(e); showMessage('WhatsApp share failed'); }
}

function shareViaInstagram() {
    try {
        const state = { board: gameBoard, currPlayer, playerXName, playerOName, aiEnabled, aiMode };
        const url = buildShareURL(state);
        // Instagram web doesn't support direct URL sharing reliably — show visible modal so user can copy/paste
        copyToClipboard(url).then(() => showMessage('Link copied to clipboard')).catch(() => showMessage('Could not copy link'));
        showShareModal(url);
    } catch (e) { console.warn(e); showMessage('Instagram share failed'); }
}

function shareViaNative() {
    try {
        const state = { board: gameBoard, currPlayer, playerXName, playerOName, aiEnabled, aiMode };
        const url = buildShareURL(state);
        if (navigator.share) {
            navigator.share({ title: 'Tic Tac Toe — game', text: 'Join this game', url }).then(() => showMessage('Shared successfully')).catch(() => { copyToClipboard(url).then(()=>showMessage('Link copied')) });
            return;
        }
        copyToClipboard(url).then(()=> showMessage('Share link copied to clipboard')).catch(()=> showMessage('Could not copy link'));
        showShareModal(url);
    } catch (e) { console.warn(e); showMessage('Share failed'); }
}

function showShareModal(url) {
    try {
        if (!url) return;
        let m = document.getElementById('ttt-share-modal');
        if (!m) {
            m = document.createElement('div');
            m.id = 'ttt-share-modal';
            m.style.position = 'fixed';
            m.style.left = '0';
            m.style.top = '0';
            m.style.width = '100%';
            m.style.height = '100%';
            m.style.display = 'flex';
            m.style.alignItems = 'center';
            m.style.justifyContent = 'center';
            m.style.background = 'rgba(0,0,0,0.45)';
            m.style.zIndex = '9999';
            m.innerHTML = `<div id="ttt-share-box" style="background:#fff;color:#000;padding:16px;border-radius:8px;max-width:92%;width:420px;box-shadow:0 6px 24px rgba(0,0,0,.3);">
                <div style="margin-bottom:8px;font-weight:600">Share link</div>
                <textarea id="ttt-share-text" style="width:100%;height:80px;border:1px solid #ccc;padding:8px;border-radius:4px;resize:none;">${url}</textarea>
                <div style="display:flex;gap:8px;margin-top:8px;justify-content:flex-end;">
                    <button id="ttt-share-copy">Copy</button>
                    <button id="ttt-share-open">Open</button>
                    <button id="ttt-share-close">Close</button>
                </div>
            </div>`;
            document.body.appendChild(m);
            document.getElementById('ttt-share-copy').addEventListener('click', () => {
                const t = document.getElementById('ttt-share-text');
                if (t) copyToClipboard(t.value).then(()=> showMessage('Copied')).catch(()=> showMessage('Copy failed'));
            });
            document.getElementById('ttt-share-open').addEventListener('click', () => {
                const t = document.getElementById('ttt-share-text');
                if (t) window.open(t.value, '_blank');
            });
            document.getElementById('ttt-share-close').addEventListener('click', () => {
                const mm = document.getElementById('ttt-share-modal');
                if (mm) mm.style.display = 'none';
            });
        }
        const ta = document.getElementById('ttt-share-text');
        if (ta) ta.value = url;
        m.style.display = 'flex';
        // pop animate the share box for better UX
        try {
            const box = document.getElementById('ttt-share-box');
            if (box) {
                box.classList.remove('pop-animate');
                void box.offsetWidth;
                box.classList.add('pop-animate');
                box.addEventListener('animationend', function _rm2() { box.classList.remove('pop-animate'); box.removeEventListener('animationend', _rm2); });
            }
        } catch (e) { }
    } catch (e) { console.warn('showShareModal error', e); }
}

function signOut() {
    try {
        // remove session and reload to show login
        try { localStorage.removeItem('ttt_currentUser'); } catch (e) {}
        showMessage('Signed out', 1200);
        setTimeout(() => { window.location.reload(); }, 600);
    } catch (e) { console.warn('signOut failed', e); }
}

function playAsGuest() {
    try {
        const guest = { username: 'Guest-' + Math.floor(Math.random()*9000+1000), email: '' };
        setCurrentUser(guest);
        playerXName = guest.username;
        saveSettings();
        updateNamesUI();
        hideWelcome(() => { if (appEl) appEl.style.display = 'block'; gameStarted = true; updateTurnIndicator(); });
        showMessage('Playing as ' + guest.username);
    } catch (e) { console.warn('playAsGuest failed', e); }
}

/* UI sounds: small feedback tones for buttons and actions */
function playUISound(name) {
    // don't attempt if audio unavailable
    const ctx = getAudioCtx();
    if (!ctx) return;
    switch (name) {
        case 'click':
            playTone(880, 0, 0.04, 'sine', 0.06);
            break;
        case 'confirm':
            playTone(660, 0, 0.06, 'sine', 0.08);
            playTone(880, 0.08, 0.06, 'sine', 0.07);
            break;
        case 'error':
            playTone(220, 0, 0.08, 'sawtooth', 0.08);
            break;
        case 'restart':
            playTone(520, 0, 0.06, 'sine', 0.07);
            playTone(440, 0.07, 0.06, 'sine', 0.06);
            break;
        case 'undo':
            playTone(480, 0, 0.06, 'triangle', 0.06);
            break;
        default:
            playTone(720, 0, 0.03, 'sine', 0.04);
    }
}

/* Cool Popup Helper */
function showCoolPopup(message, icon = '✨') {
    if (!document.getElementById('ttt-cool-popup-style')) {
        const style = document.createElement('style');
        style.id = 'ttt-cool-popup-style';
        style.textContent = `
            .ttt-cool-popup {
                position: fixed;
                top: -80px;
                left: 50%;
                transform: translateX(-50%);
                background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
                color: #fff;
                padding: 12px 24px;
                border-radius: 50px;
                box-shadow: 0 10px 25px rgba(0,0,0,0.3);
                font-family: 'Segoe UI', sans-serif;
                font-size: 16px;
                font-weight: 600;
                z-index: 11000;
                display: flex;
                align-items: center;
                gap: 10px;
                transition: top 0.5s cubic-bezier(0.68, -0.55, 0.265, 1.55);
                pointer-events: none;
                white-space: nowrap;
            }
            .ttt-cool-popup.show {
                top: 30px;
            }
        `;
        document.head.appendChild(style);
    }
    const el = document.createElement('div');
    el.className = 'ttt-cool-popup';
    el.innerHTML = `<span style="font-size:1.2em">${icon}</span><span>${message}</span>`;
    document.body.appendChild(el);
    // force reflow
    void el.offsetWidth;
    el.classList.add('show');
    setTimeout(() => {
        el.classList.remove('show');
        setTimeout(() => el.remove(), 500);
    }, 2500);
}

/* Button Animations */
function addButtonAnimations() {
    if (!document.getElementById('ttt-btn-anim-style')) {
        const style = document.createElement('style');
        style.id = 'ttt-btn-anim-style';
        style.textContent = `
            @keyframes tttBtnPulse {
                0% { transform: scale(1); box-shadow: 0 0 0 0 rgba(118, 75, 162, 0.7); }
                70% { transform: scale(1.03); box-shadow: 0 0 0 10px rgba(118, 75, 162, 0); }
                100% { transform: scale(1); box-shadow: 0 0 0 0 rgba(118, 75, 162, 0); }
            }
            .ttt-pulse-btn {
                animation: tttBtnPulse 2s infinite;
            }
            .ttt-pulse-btn:hover {
                animation: none;
                transform: scale(1.05);
            }
        `;
        document.head.appendChild(style);
    }
    const guest = document.getElementById('guest-button');
    const local = document.getElementById('play-local');
    if (guest) guest.classList.add('ttt-pulse-btn');
    if (local) local.classList.add('ttt-pulse-btn');
}

/* Profile & Stats Functions */
function createProfileUI() {
    // Create Profile Button in Topbar
    const topbarControls = document.querySelector('.topbar-controls');
    if (topbarControls) {
        const btn = document.createElement('button');
        btn.id = 'profile-button';
        btn.className = 'settings-button';
        btn.innerHTML = 'Profile';
        btn.style.marginLeft = '8px';
        btn.addEventListener('click', showProfile);
        topbarControls.appendChild(btn);
    }

    // Create Profile Overlay
    const overlay = document.createElement('div');
    overlay.id = 'profile-overlay';
    overlay.className = 'welcome-overlay';
    overlay.style.display = 'none';
    overlay.innerHTML = `
        <div class="welcome-bg"></div>
        <div class="profile-card pop-animate">
            <div class="profile-header">
                <div class="profile-avatar">👤</div>
                <h2 id="profile-name" class="profile-name">Player Name</h2>
                <div id="profile-rank" class="profile-rank">Novice</div>
            </div>
            <div class="stats-grid">
                <div class="stat-box">
                    <span class="stat-value" id="stat-matches">0</span>
                    <span class="stat-label">Matches</span>
                </div>
                <div class="stat-box">
                    <span class="stat-value" id="stat-wins">0</span>
                    <span class="stat-label">Wins</span>
                </div>
                <div class="stat-box">
                    <span class="stat-value" id="stat-winrate">0%</span>
                    <span class="stat-label">Win Rate</span>
                </div>
                <div class="stat-box">
                    <span class="stat-value" id="stat-best">None</span>
                    <span class="stat-label">Best Diff.</span>
                </div>
            </div>
            <div class="detailed-stats">
                <div class="d-stat"><span>Losses:</span> <span id="stat-losses">0</span></div>
                <div class="d-stat"><span>Draws:</span> <span id="stat-draws">0</span></div>
            </div>
            <button id="close-profile" class="btn-start" style="margin-top:20px;width:100%">Close</button>
        </div>
    `;
    document.body.appendChild(overlay);
    document.getElementById('close-profile').addEventListener('click', hideProfile);
}

function showProfile() {
    const overlay = document.getElementById('profile-overlay');
    if (!overlay) return;
    const stats = loadUserStats();
    document.getElementById('profile-name').innerText = playerXName;
    document.getElementById('stat-matches').innerText = stats.matches;
    document.getElementById('stat-wins').innerText = stats.wins;
    document.getElementById('stat-losses').innerText = stats.losses;
    document.getElementById('stat-draws').innerText = stats.draws;
    const winRate = stats.matches > 0 ? Math.round((stats.wins / stats.matches) * 100) : 0;
    document.getElementById('stat-winrate').innerText = winRate + '%';
    document.getElementById('stat-best').innerText = stats.bestDifficulty || '-';
    const rankEl = document.getElementById('profile-rank');
    if (stats.wins > 50) rankEl.innerText = 'Grandmaster';
    else if (stats.wins > 20) rankEl.innerText = 'Veteran';
    else if (stats.wins > 5) rankEl.innerText = 'Rookie';
    else rankEl.innerText = 'Novice';
    overlay.style.display = 'flex';
    overlay.classList.remove('hide');
    if (appEl) appEl.classList.add('blurred');
}

function hideProfile() {
    const overlay = document.getElementById('profile-overlay');
    if (!overlay) return;
    overlay.classList.add('hide');
    setTimeout(() => { overlay.style.display = 'none'; if (appEl) appEl.classList.remove('blurred'); }, 600);
}

function loadUserStats() {
    const key = 'ttt_stats_' + playerXName;
    try { const raw = localStorage.getItem(key); if (raw) return JSON.parse(raw); } catch(e) {}
    return { matches: 0, wins: 0, losses: 0, draws: 0, bestDifficulty: null };
}

function saveUserStats(stats) {
    try { localStorage.setItem('ttt_stats_' + playerXName, JSON.stringify(stats)); } catch(e) {}
}

function recordGameResult(result) {
    const stats = loadUserStats();
    stats.matches++;
    if (result === 'win') {
        stats.wins++;
        if (aiEnabled) {
            const levels = ['easy', 'hard', 'difficult', 'extreme'];
            const currentIdx = levels.indexOf(aiMode);
            const bestIdx = stats.bestDifficulty ? levels.indexOf(stats.bestDifficulty) : -1;
            if (currentIdx > bestIdx) stats.bestDifficulty = aiMode;
        }
    } else if (result === 'loss') stats.losses++;
    else stats.draws++;
    saveUserStats(stats);
    checkThemeUnlocks(stats);
}

/* Replay Feature */
function replayMatch() {
    if (gameMoves.length === 0) return;
    
    // Capture message before hiding
    const msgEl = document.getElementById('result-message');
    const msgText = msgEl ? msgEl.innerText : (document.getElementById('result-text').innerText || 'Game Over');

    hideResultModal();
    isReplaying = true;

    // Reset board visuals only (keep game state as is)
    for (let cell of gameCells) {
        cell.innerText = '';
        cell.className = 'game-cell';
    }

    let step = 0;
    function nextStep() {
        if (!isReplaying) return; // safety check
        if (step >= gameMoves.length) {
            isReplaying = false;
            // Restore winning highlight
            for (let win of winningConditions) {
                const a = gameBoard[win[0]], b = gameBoard[win[1]], c = gameBoard[win[2]];
                if (a === b && b === c && a !== '') {
                    for (let i of win) gameCells[i].classList.add('winning-game-cell');
                }
            }
            // Show result modal again
            const last = gameMoves[gameMoves.length - 1];
            if (last) updateLastMoveHighlight(last.index);
            showResultModal(msgText);
            return;
        }

        const move = gameMoves[step];
        const cell = gameCells[move.index];
        // If cell was already filled (e.g. by forceAIWin overwriting), update it
        cell.innerText = move.player;
        cell.className = 'game-cell'; // reset to remove previous placed-x/o if overwriting
        cell.classList.add(move.player === playerXSymbol ? 'placed-x' : 'placed-o');
        updateLastMoveHighlight(move.index);
        playMoveSound(move.player);
        step++;
        setTimeout(nextStep, 600);
    }
    nextStep();
}

/* Hint Feature */
function useHint() {
    if (!gameStarted || gameOver || isReplaying) return;
    if (hintsUsed >= maxHints) return;
    if (aiEnabled && currPlayer === playerOSymbol) return; // Don't hint during AI turn

    for (let c of gameCells) c.classList.remove('hint-cell');

    const move = chooseBestMoveMinimax(gameBoard, currPlayer);
    if (move !== -1) {
        gameCells[move].classList.add('hint-cell');
        hintsUsed++;
        updateHintButton();
        playUISound('click');
    }
}

function updateHintButton() {
    const btn = document.getElementById('hint-button');
    if (!btn) return;
    const remaining = maxHints - hintsUsed;
    btn.innerText = `Hint (${remaining})`;
    btn.disabled = remaining <= 0 || gameOver;
}

/* Theme Unlock System */
const themeConfig = [
    { id: 'dark', name: 'Dark', locked: false },
    { id: 'light', name: 'Light', locked: false },
    { id: 'ocean', name: 'Ocean 🌊', locked: true, req: '5 Wins', check: (s) => s.wins >= 5 },
    { id: 'cyberpunk', name: 'Cyberpunk 🔮', locked: true, req: 'Win vs Hard AI', check: (s) => ['hard','difficult','extreme'].includes(s.bestDifficulty) }
];

function initThemes() {
    const saved = loadTheme();
    // Ensure UI is populated
    updateThemeUI();
    // Apply saved theme (fallback to dark if locked or invalid)
    if (isThemeUnlocked(saved)) {
        applyTheme(saved);
    } else {
        applyTheme('dark');
    }
}

function isThemeUnlocked(id) {
    const t = themeConfig.find(x => x.id === id);
    if (!t) return false;
    if (!t.locked) return true;
    // check localStorage for unlocked list
    const unlocked = getUnlockedThemes();
    return unlocked.includes(id);
}

function getUnlockedThemes() {
    try { const r = localStorage.getItem('ttt_unlocked_themes'); return r ? JSON.parse(r) : []; } catch(e){ return []; }
}

function unlockTheme(id) {
    const unlocked = getUnlockedThemes();
    if (!unlocked.includes(id)) {
        unlocked.push(id);
        localStorage.setItem('ttt_unlocked_themes', JSON.stringify(unlocked));
        showCoolPopup(`Theme Unlocked: ${id.toUpperCase()}!`, '🎨');
        updateThemeUI();
    }
}

function checkThemeUnlocks(stats) {
    themeConfig.forEach(t => {
        if (t.locked && !isThemeUnlocked(t.id)) {
            if (t.check && t.check(stats)) {
                unlockTheme(t.id);
            }
        }
    });
}

function updateThemeUI() {
    const current = loadTheme();
    
    // 1. Update Topbar Select
    const select = document.getElementById('theme-select');
    if (select) {
        select.innerHTML = '';
        themeConfig.forEach(t => {
            if (!t.locked || isThemeUnlocked(t.id)) {
                const opt = document.createElement('option');
                opt.value = t.id;
                opt.innerText = t.name;
                select.appendChild(opt);
            }
        });
        select.value = current;
    }

    // 2. Update Modal Grid
    const grid = document.getElementById('modal-theme-list');
    if (grid) {
        grid.innerHTML = '';
        themeConfig.forEach(t => {
            const unlocked = !t.locked || isThemeUnlocked(t.id);
            const btn = document.createElement('div');
            btn.className = `theme-btn ${current === t.id ? 'active' : ''} ${!unlocked ? 'locked' : ''}`;
            btn.innerText = unlocked ? t.name : `🔒 ${t.req}`;
            if (unlocked) {
                btn.onclick = () => setTheme(t.id);
            }
            grid.appendChild(btn);
        }); 
    }
}

function setTheme(id) {
    applyTheme(id);
    saveTheme(id);
    updateThemeUI();
}

/* Pause Feature */
function createPauseUI() {
    const topbar = document.querySelector('.topbar-controls');
    if (topbar) {
        const btn = document.createElement('button');
        btn.id = 'pause-button';
        btn.className = 'settings-button';
        btn.style.marginLeft = '8px';
        btn.style.minWidth = '40px';
        btn.innerHTML = '⏸️';
        btn.title = "Pause Game";
        btn.addEventListener('click', togglePause);
        const profileBtn = document.getElementById('profile-button');
        if (profileBtn) topbar.insertBefore(btn, profileBtn);
        else topbar.appendChild(btn);
    }

    if (!document.getElementById('pause-overlay')) {
        const overlay = document.createElement('div');
        overlay.id = 'pause-overlay';
        overlay.style.display = 'none';
        overlay.style.position = 'fixed';
        overlay.style.top = '0';
        overlay.style.left = '0';
        overlay.style.width = '100%';
        overlay.style.height = '100%';
        overlay.style.background = 'rgba(0,0,0,0.5)';
        overlay.style.backdropFilter = 'blur(8px)';
        overlay.style.zIndex = '2000';
        overlay.style.alignItems = 'center';
        overlay.style.justifyContent = 'center';
        overlay.style.flexDirection = 'column';
        overlay.innerHTML = `
            <div style="color:#fff;font-size:3rem;font-weight:800;margin-bottom:30px;text-shadow:0 4px 12px rgba(0,0,0,0.5);letter-spacing:2px;">PAUSED</div>
            <button id="resume-button" class="btn-start" style="padding:15px 40px;font-size:1.5rem;border-radius:50px;box-shadow:0 10px 25px rgba(0,0,0,0.3);cursor:pointer;">RESUME</button>
        `;
        document.body.appendChild(overlay);
        document.getElementById('resume-button').addEventListener('click', togglePause);
    }
}

function togglePause() {
    if (!gameStarted || gameOver) return;
    gamePaused = !gamePaused;
    const overlay = document.getElementById('pause-overlay');
    const btn = document.getElementById('pause-button');
    if (gamePaused) {
        stopTimer();
        if (overlay) overlay.style.display = 'flex';
        if (appEl) appEl.classList.add('blurred');
        if (btn) btn.innerHTML = '▶️';
    } else {
        startTimer();
        if (overlay) overlay.style.display = 'none';
        if (appEl) appEl.classList.remove('blurred');
        if (btn) btn.innerHTML = '⏸️';
    }
    playUISound('click');
}

/* Timer Functions */
function createTimerUI() {
    const topbar = document.querySelector('.topbar-controls');
    if (topbar) {
        const timerEl = document.createElement('div');
        timerEl.id = 'game-timer';
        timerEl.className = 'game-timer';
        timerEl.innerText = formatTime(gameTime);
        timerEl.style.marginLeft = '12px';
        timerEl.style.marginRight = '4px';
        timerEl.style.fontFamily = 'monospace';
        timerEl.style.fontSize = '1.1rem';
        timerEl.style.fontWeight = 'bold';
        timerEl.style.color = 'inherit';
        timerEl.style.display = 'flex';
        timerEl.style.alignItems = 'center';
        
        const pauseBtn = document.getElementById('pause-button');
        if (pauseBtn) topbar.insertBefore(timerEl, pauseBtn);
        else {
            const profileBtn = document.getElementById('profile-button');
            if (profileBtn) topbar.insertBefore(timerEl, profileBtn);
            else topbar.appendChild(timerEl);
        }
    }
}

function startTimer() {
    stopTimer();
    timerInterval = setInterval(() => {
        gameTime++;
        updateTimerUI();
    }, 1000);
}

function stopTimer() {
    if (timerInterval) clearInterval(timerInterval);
    timerInterval = null;
}

function updateTimerUI() {
    const el = document.getElementById('game-timer');
    if (el) el.innerText = formatTime(gameTime);
}

function formatTime(seconds) {
    const m = Math.floor(seconds / 60).toString().padStart(2, '0');
    const s = (seconds % 60).toString().padStart(2, '0');
    return `${m}:${s}`;
}

function updateLastMoveHighlight(index) {
    for (let c of gameCells) c.classList.remove('last-move');
    if (index >= 0 && index < gameCells.length) {
        gameCells[index].classList.add('last-move');
    }
}