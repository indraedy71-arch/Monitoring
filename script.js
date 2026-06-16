// ============================================================
// Live Stream Dashboard — Multi-User Real-Time via Firebase
// ============================================================

import { initializeApp }         from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getDatabase, ref, set, onValue, remove, get }
                                  from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";

// ------- State global ----------------------------------------
let db       = null;
let roomRef  = null;
let roomName = "main";

let videos = [];   // array of YouTube IDs
let pinned = "";   // ID video utama


// ============================================================
// INISIALISASI FIREBASE
// ============================================================

const firebaseConfig = {
  apiKey: "AIzaSyA_6MTwDrd6LLUl10akO3Fa2C2NYHkElxg",
  authDomain: "displayer-4ec24.firebaseapp.com",
  databaseURL: "https://displayer-4ec24-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "displayer-4ec24",
  storageBucket: "displayer-4ec24.firebasestorage.app",
  messagingSenderId: "46767273157",
  appId: "1:426767273157:web:09c8ef3fde14e9ec6e74ac",
  measurementId: "G-GFDZQSSF21"
};

// Inisialisasi Firebase
const app = initializeApp(firebaseConfig);
db = getDatabase(app);

// Langsung mulai dashboard dengan room "main"
startDashboard("main");

// ============================================================
// DASHBOARD
// ============================================================

function startDashboard(room) {

    roomName = room;

    // Update badge room
    document.getElementById("roomBadge").textContent = "● Room: " + roomName;

    // Referensi ke room di Realtime Database
    roomRef = ref(db, "rooms/" + roomName);

    // ---- Listen perubahan real-time -------------------------
    onValue(roomRef, (snapshot) => {

        const data = snapshot.val() || {};

        videos = Array.isArray(data.videos) ? data.videos : [];
        pinned = data.pinned || (videos[0] ?? "");

        render();
        updateSyncStatus(true);

    }, (error) => {
        updateSyncStatus(false);
        console.error("Firebase error:", error);
    });
}


// ---- Tulis state ke Firebase --------------------------------
function saveToFirebase() {
    if (!roomRef) return;

    set(roomRef, {
        videos : videos,
        pinned : pinned,
        updatedAt: Date.now()
    });
}


// ============================================================
// FUNGSI UTAMA
// ============================================================

window.openPopup = function () {
    document.getElementById("popup").style.display = "flex";
    setTimeout(() => document.getElementById("youtubeLink").focus(), 50);
};

window.closePopup = function () {
    document.getElementById("popup").style.display = "none";
    document.getElementById("youtubeLink").value   = "";
};


function getYoutubeId(url) {

    const patterns = [
        /[?&]v=([^&#]+)/,
        /youtu\.be\/([^?#]+)/,
        /\/live\/([^?#]+)/,
        /\/embed\/([^?#]+)/,
    ];

    for (const p of patterns) {
        const m = url.match(p);
        if (m) return m[1];
    }

    return "";
}


window.addVideo = function () {

    const url = document.getElementById("youtubeLink").value.trim();
    const id  = getYoutubeId(url);

    if (!id) {
        alert("❌ Link YouTube tidak valid.");
        return;
    }

    if (videos.includes(id)) {
        alert("⚠️ Video sudah ada di dashboard.");
        return;
    }

    videos.push(id);
    pinned = id;           // video baru langsung jadi video utama

    saveToFirebase();      // Firebase akan trigger onValue → render()

    closePopup();
};


// ============================================================
// RENDER
// ============================================================

function createCard(id) {

    const div = document.createElement("div");
    div.className = "video-card";

    div.innerHTML = `
        <button class="pin-btn" title="Jadikan video utama">⭐</button>
        <button class="delete-btn" title="Hapus video">✖</button>
        <iframe
            src="https://www.youtube.com/embed/${id}?autoplay=1&mute=1"
            allow="autoplay"
            allowfullscreen>
        </iframe>
    `;

    // Klik card → jadikan video utama
    div.onclick = () => {
        pinned = id;
        saveToFirebase();
    };

    // Tombol pin
    div.querySelector(".pin-btn").onclick = (e) => {
        e.stopPropagation();
        pinned = id;
        saveToFirebase();
    };

    // Tombol hapus
    div.querySelector(".delete-btn").onclick = (e) => {
        e.stopPropagation();
        videos = videos.filter(v => v !== id);
        if (id === pinned) pinned = videos[0] ?? "";
        saveToFirebase();
    };

    return div;
}


function render() {

    const mainVideo   = document.getElementById("mainVideo");
    const sideVideos  = document.getElementById("sideVideos");
    const bottomVideos = document.getElementById("bottomVideos");

    mainVideo.innerHTML    = "";
    sideVideos.innerHTML   = "";
    bottomVideos.innerHTML = "";

    if (videos.length === 0) return;

    // ---- Video utama (dengan suara) -------------------------
    const mainFrame = document.createElement("iframe");
    mainFrame.src   = `https://www.youtube.com/embed/${pinned}?autoplay=1`;
    mainFrame.allow = "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture";
    mainFrame.allowFullscreen = true;
    mainVideo.appendChild(mainFrame);

    // ---- Video lainnya --------------------------------------
    const others    = videos.filter(v => v !== pinned);
    const sideCount = 5;

    sideVideos.style.gridTemplateRows =
        `repeat(${Math.min(sideCount, others.length)}, 1fr)`;

    others.forEach((id, index) => {
        const card = createCard(id);
        if (index < sideCount) {
            sideVideos.appendChild(card);
        } else {
            bottomVideos.appendChild(card);
        }
    });
}


// ============================================================
// UI HELPERS
// ============================================================

function updateSyncStatus(online) {
    const el = document.getElementById("syncStatus");
    el.textContent = online ? "🟢 Terhubung" : "🔴 Terputus";
    el.style.color  = online ? "#4ade80" : "#f87171";
}

function showError(msg) {
    const box = document.getElementById("errorBox");
    box.textContent    = msg;
    box.style.display  = "block";
}

function hideError() {
    document.getElementById("errorBox").style.display = "none";
}





// Tutup popup dengan Escape
document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closePopup();
});

// Enter di input URL → addVideo
document.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && document.getElementById("popup").style.display === "flex") {
        window.addVideo();
    }
});