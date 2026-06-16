// ============================================================
// Live Stream Dashboard — Multi-User Real-Time via Firebase
// ============================================================

import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getDatabase, ref, set, update, onValue, remove, get, push, onChildAdded, onChildRemoved, onDisconnect }
    from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";

// ------- State global ----------------------------------------
let db = null;
let roomRef = null;
let roomName = "main";

let videos = [];   // array of YouTube IDs
let pinned = "";   // ID video utama

// ------- WebRTC State ----------------------------------------
const myUid = Math.random().toString(36).substring(2, 15);
let localStream = null;
let peerConnections = {}; // { uid: RTCPeerConnection }
let isVoiceActive = false;
let isMuted = false;
let iceServers = null;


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

        const newVideos = Array.isArray(data.videos) ? data.videos : [];
        const newPinned = data.pinned || (newVideos[0] ?? "");

        // Cek apakah data video benar-benar berubah (mengabaikan perubahan WebRTC dll)
        const isVideosChanged = JSON.stringify(newVideos) !== JSON.stringify(videos);
        const isPinnedChanged = newPinned !== pinned;

        if (!isVideosChanged && !isPinnedChanged && document.getElementById("mainVideo").innerHTML !== "") {
            // Tidak ada perubahan pada video, jangan render ulang
            return;
        }

        videos = newVideos;
        pinned = newPinned;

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

    update(roomRef, {
        videos: videos,
        pinned: pinned,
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
    document.getElementById("youtubeLink").value = "";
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
    const id = getYoutubeId(url);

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

    saveToFirebase();      
    render(); // Update UI secara instan

    closePopup();
};


// ============================================================
// RENDER
// ============================================================

const videoCards = {}; // Cache untuk menyimpan elemen kartu video agar tidak ter-refresh

function createCard(id) {
    if (videoCards[id]) return videoCards[id];

    const div = document.createElement("div");
    div.className = "video-card";
    div.id = "card_" + id;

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
        if (pinned !== id) {
            pinned = id;
            saveToFirebase();
            render(); // Update UI secara instan
        }
    };

    // Tombol pin
    div.querySelector(".pin-btn").onclick = (e) => {
        e.stopPropagation();
        if (pinned !== id) {
            pinned = id;
            saveToFirebase();
            render(); // Update UI secara instan
        }
    };

    // Tombol hapus
    div.querySelector(".delete-btn").onclick = (e) => {
        e.stopPropagation();
        videos = videos.filter(v => v !== id);
        if (id === pinned) pinned = videos[0] ?? "";
        saveToFirebase();
        render(); // Update UI secara instan
    };

    videoCards[id] = div;
    return div;
}


function render() {
    const mainVideo = document.getElementById("mainVideo");
    const sideVideos = document.getElementById("sideVideos");
    const bottomVideos = document.getElementById("bottomVideos");

    if (videos.length === 0) {
        mainVideo.innerHTML = "";
        sideVideos.innerHTML = "";
        bottomVideos.innerHTML = "";
        return;
    }

    // ---- Video utama (dengan suara) -------------------------
    // Cek apakah video utama saat ini sudah sesuai
    const currentMainFrame = mainVideo.querySelector("iframe");
    const expectedMainSrc = `https://www.youtube.com/embed/${pinned}?autoplay=1`;
    
    if (!currentMainFrame || currentMainFrame.src !== expectedMainSrc) {
        mainVideo.style.position = "relative"; // Agar tombol hapus bisa ditaruh di pojok
        
        mainVideo.innerHTML = `
            <button class="delete-btn" style="opacity: 0.8; z-index: 50;" title="Hapus video utama">✖</button>
            <iframe
                src="${expectedMainSrc}"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowfullscreen>
            </iframe>
        `;
        
        // Fungsi hapus untuk video utama
        mainVideo.querySelector(".delete-btn").onclick = (e) => {
            e.stopPropagation();
            videos = videos.filter(v => v !== pinned);
            pinned = videos[0] ?? ""; // pindah pin ke video pertama yang tersisa
            saveToFirebase();
            render(); // Update UI secara instan
        };
    }

    // ---- Bersihkan card yang sudah dihapus ------------------
    Object.keys(videoCards).forEach(id => {
        if (!videos.includes(id) || id === pinned) {
            if (videoCards[id] && videoCards[id].parentNode) {
                videoCards[id].parentNode.removeChild(videoCards[id]);
            }
            if (!videos.includes(id)) {
                delete videoCards[id]; // Hapus dari cache jika benar-benar dihapus
            }
        }
    });

    // ---- Video lainnya --------------------------------------
    const others = videos.filter(v => v !== pinned);
    const sideCount = 5;

    sideVideos.style.gridTemplateRows =
        `repeat(${Math.min(sideCount, Math.max(1, others.length))}, 1fr)`;

    others.forEach((id, index) => {
        const card = createCard(id);
        const targetContainer = index < sideCount ? sideVideos : bottomVideos;
        
        // Hanya pindahkan ke container jika belum ada di sana
        if (card.parentNode !== targetContainer) {
            targetContainer.appendChild(card);
        }
    });

    // PENTING: Workaround untuk Bug Browser (Acoustic Echo Cancellation)
    // Saat video YouTube baru berputar, browser kadang mematikan mikrofon secara otomatis
    // untuk mencegah suara masuk kembali (feedback). Kita lakukan "refresh mic" otomatis di sini.
    if (typeof isVoiceActive !== 'undefined' && isVoiceActive && localStream && !isMuted) {
        localStream.getAudioTracks().forEach(track => {
            track.enabled = false;
            setTimeout(() => {
                if (!isMuted) track.enabled = true;
            }, 100); // nyalakan lagi setelah 100 milidetik
        });
    }
}


// ============================================================
// UI HELPERS
// ============================================================

function updateSyncStatus(online) {
    const el = document.getElementById("syncStatus");
    el.textContent = online ? "🟢 Terhubung" : "🔴 Terputus";
    el.style.color = online ? "#4ade80" : "#f87171";
}

function showError(msg) {
    const box = document.getElementById("errorBox");
    box.textContent = msg;
    box.style.display = "block";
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


// ============================================================
// WEBRTC VOICE CHAT (OPEN MIC)
// ============================================================

window.toggleVoice = async function() {
    const btn = document.getElementById("voiceBtn");
    
    if (!isVoiceActive) {
        // Start Voice
        try {
            // Minta izin mic
            localStream = await navigator.mediaDevices.getUserMedia({
                audio: { echoCancellation: true, noiseSuppression: true },
                video: false
            });
            isVoiceActive = true;
            isMuted = false;
            
            btn.classList.add("active");
            btn.classList.remove("muted");
            btn.querySelector(".text").textContent = "Mute";
            btn.querySelector(".icon").textContent = "🎙️";
            
            // Ambil kredensial TURN server dari API Metered.ca
            if (!iceServers) {
                try {
                    const response = await fetch("https://eduquiz.metered.live/api/v1/turn/credentials?apiKey=082dcb65db4ee4b6395dc6f7f2ef6f41beb0");
                    const servers = await response.json();
                    iceServers = { iceServers: servers };
                } catch (err) {
                    console.error("Gagal mengambil kredensial TURN:", err);
                    // Fallback ke STUN Google jika API gagal
                    iceServers = {
                        iceServers: [
                            { urls: 'stun:stun.l.google.com:19302' },
                            { urls: 'stun:stun1.l.google.com:19302' }
                        ]
                    };
                }
            }

            joinWebRTC();
        } catch (err) {
            console.error("Error accessing microphone:", err);
            alert("❌ Tidak bisa mengakses mikrofon. Pastikan izin diberikan.");
        }
    } else {
        // Toggle Mute / Leave
        if (!isMuted) {
            // Mute
            localStream.getAudioTracks().forEach(track => track.enabled = false);
            isMuted = true;
            btn.classList.remove("active");
            btn.classList.add("muted");
            btn.querySelector(".text").textContent = "Unmute";
            btn.querySelector(".icon").textContent = "🔇";
        } else {
            // Unmute
            localStream.getAudioTracks().forEach(track => track.enabled = true);
            isMuted = false;
            btn.classList.add("active");
            btn.classList.remove("muted");
            btn.querySelector(".text").textContent = "Mute";
            btn.querySelector(".icon").textContent = "🎙️";
        }
        // Note: To completely leave, user can refresh, or we can add a long-press/separate button.
        // For simplicity, click toggles mute.
    }
};

function joinWebRTC() {
    console.log("Joining WebRTC with UID:", myUid);
    const usersRef = ref(db, `rooms/${roomName}/webrtc/users`);
    const myUserRef = ref(db, `rooms/${roomName}/webrtc/users/${myUid}`);
    const signalsRef = ref(db, `rooms/${roomName}/webrtc/signals/${myUid}`);

    // Hapus sesi jika disconnect
    onDisconnect(myUserRef).remove();
    set(myUserRef, { joinedAt: Date.now() });

    // Listen untuk pengguna baru yang bergabung
    onChildAdded(usersRef, (snapshot) => {
        const otherUid = snapshot.key;
        if (otherUid !== myUid) {
            console.log("Detected other user:", otherUid);
            // Untuk menghindari konflik (kedua sisi mengirim penawaran),
            // hanya satu pihak yang membuat penawaran (berdasarkan urutan UID)
            if (myUid > otherUid) {
                console.log("I am initiator for", otherUid);
                createPeerConnection(otherUid, true);
            } else {
                console.log("I am waiting for offer from", otherUid);
            }
        }
    });

    // Listen ketika pengguna keluar dari room
    onChildRemoved(usersRef, (snapshot) => {
        const otherUid = snapshot.key;
        console.log("User left:", otherUid);
        if (peerConnections[otherUid]) {
            peerConnections[otherUid].close();
            delete peerConnections[otherUid];
        }
        const audioEl = document.getElementById("audio_" + otherUid);
        if (audioEl) audioEl.remove();
    });

    // Listen untuk sinyal yang masuk (Offer, Answer, ICE Candidates)
    onChildAdded(signalsRef, async (snapshot) => {
        const signal = snapshot.val();
        const fromUid = signal.from;
        console.log(`Received ${signal.type} from ${fromUid}`);

        if (signal.type === 'offer') {
            const pc = createPeerConnection(fromUid, false);
            await pc.setRemoteDescription(new RTCSessionDescription(signal.data));
            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);
            console.log("Sending answer to", fromUid);
            sendSignal(fromUid, 'answer', answer);
            
            // Tambahkan kandidat ICE yang mungkin tertunda
            if (pc.pendingCandidates) {
                pc.pendingCandidates.forEach(c => pc.addIceCandidate(new RTCIceCandidate(c)).catch(e => console.error(e)));
                pc.pendingCandidates = [];
            }
        } else if (signal.type === 'answer') {
            const pc = peerConnections[fromUid];
            if (pc) {
                try {
                    await pc.setRemoteDescription(new RTCSessionDescription(signal.data));
                    console.log("Remote description set from answer");
                } catch (err) {
                    console.error("Failed to set answer:", err);
                }
            }
            // Tambahkan kandidat ICE yang mungkin tertunda
            if (pc && pc.pendingCandidates) {
                pc.pendingCandidates.forEach(c => pc.addIceCandidate(new RTCIceCandidate(c)).catch(e => console.error(e)));
                pc.pendingCandidates = [];
            }
        } else if (signal.type === 'candidate') {
            let pc = peerConnections[fromUid];
            if (!pc) {
                pc = createPeerConnection(fromUid, false);
            }
            if (pc.remoteDescription) {
                pc.addIceCandidate(new RTCIceCandidate(signal.data)).catch(e => console.error(e));
            } else {
                pc.pendingCandidates = pc.pendingCandidates || [];
                pc.pendingCandidates.push(signal.data);
            }
        }
    });
}

function createPeerConnection(otherUid, isInitiator) {
    if (peerConnections[otherUid]) {
        return peerConnections[otherUid];
    }

    const pc = new RTCPeerConnection(iceServers);
    peerConnections[otherUid] = pc;

    // Tambahkan track audio lokal kita ke koneksi
    localStream.getTracks().forEach(track => pc.addTrack(track, localStream));

    // Kirim ICE candidates ke peer
    pc.onicecandidate = (event) => {
        if (event.candidate) {
            sendSignal(otherUid, 'candidate', event.candidate);
        }
    };

    // Terima audio track dari peer
    pc.ontrack = (event) => {
        console.log("Received remote track from", otherUid);
        const audioContainer = document.getElementById("audioContainer");
        let audioEl = document.getElementById("audio_" + otherUid);
        
        if (!audioEl) {
            audioEl = document.createElement("audio");
            audioEl.id = "audio_" + otherUid;
            audioEl.autoplay = true;
            // Tampilkan elemen audio sebagai kontrol untuk debugging
            audioEl.controls = true; 
            audioEl.style.height = "30px";
            audioEl.style.marginTop = "10px";
            audioContainer.style.display = "block"; // Munculkan containernya
            audioContainer.appendChild(audioEl);
        }
        
        if (event.streams && event.streams[0]) {
            audioEl.srcObject = event.streams[0];
        } else {
            audioEl.srcObject = new MediaStream([event.track]);
        }
    };

    // Bersihkan jika koneksi gagal atau ditutup
    pc.oniceconnectionstatechange = () => {
        console.log(`ICE Connection State [${otherUid}]:`, pc.iceConnectionState);
        // Jangan putus koneksi saat 'disconnected' karena bisa jadi itu hanya terputus sementara
        if (pc.iceConnectionState === 'failed' || pc.iceConnectionState === 'closed') {
            const audioEl = document.getElementById("audio_" + otherUid);
            if (audioEl) audioEl.remove();
            pc.close();
            delete peerConnections[otherUid];
        }
    };

    // Jika kita inisiator, buat Offer
    if (isInitiator) {
        console.log("Creating offer for", otherUid);
        pc.createOffer().then(async offer => {
            await pc.setLocalDescription(offer);
            sendSignal(otherUid, 'offer', offer);
        }).catch(e => console.error("Error creating offer:", e));
    }

    return pc;
}

function sendSignal(targetUid, type, data) {
    const signalRef = ref(db, `rooms/${roomName}/webrtc/signals/${targetUid}`);
    const newSignalRef = push(signalRef);
    set(newSignalRef, {
        from: myUid,
        type: type,
        data: JSON.parse(JSON.stringify(data))
    });
}