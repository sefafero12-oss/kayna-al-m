
const socket = io();

const $ = id => document.getElementById(id);

const localVideo = $("localVideo");
const remoteVideo = $("remoteVideo");
const localPlaceholder = $("localPlaceholder");
const remotePlaceholder = $("remotePlaceholder");

const statusText = $("status");
const startBtn = $("startBtn");
const nextBtn = $("nextBtn");
const endBtn = $("endBtn");
const micBtn = $("micBtn");
const cameraBtn = $("cameraBtn");

const chatForm = $("chatForm");
const messageInput = $("messageInput");
const sendBtn = $("sendBtn");
const messages = $("messages");

let localStream = null;
let peer = null;
let matched = false;
let micOn = true;
let cameraOn = true;

const rtcConfig = {
  iceServers: [
    { urls: "stun:stun.l.google.com:19302" }
  ]
};

function setStatus(text) {
  statusText.textContent = text;
}

function addMessage(text, mine = false, system = false) {
  if (messages.querySelector(".system-message")) {
    messages.innerHTML = "";
  }

  const div = document.createElement("div");

  div.className = system
    ? "system-message"
    : mine ? "message mine" : "message";

  div.textContent = text;

  messages.appendChild(div);
  messages.scrollTop = messages.scrollHeight;
}

function resetChat(text) {
  messages.innerHTML = "";
  addMessage(text, false, true);
}

function enableChat(enabled) {
  messageInput.disabled = !enabled;
  sendBtn.disabled = !enabled;
}

async function getMedia() {
  try {
    if (!window.isSecureContext ||
        !navigator.mediaDevices ||
        !navigator.mediaDevices.getUserMedia) {
      throw new Error(
        "Kamera için HTTPS veya localhost kullanmalısın."
      );
    }

    // Kamerayı aç
    const videoStream = await navigator.mediaDevices.getUserMedia({
      video: true,
      audio: false
    });

    localStream = videoStream;

    // Mikrofonu ayrı aç
    try {
      const audioStream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: false
      });

      audioStream.getAudioTracks().forEach(track => {
        localStream.addTrack(track);
      });

    } catch (error) {
      console.warn("Mikrofon açılamadı:", error);
      setStatus("Kamera açık, mikrofon kullanılamıyor.");
    }

    localVideo.srcObject = localStream;
    localVideo.muted = true;
    localVideo.autoplay = true;
    localVideo.playsInline = true;

    localVideo.style.display = "block";
    localPlaceholder.style.display = "none";

    await localVideo.play();

    console.log("KAMERA AÇILDI");

  } catch (error) {
    console.error("KAMERA HATASI:", error);

    if (error.name === "NotAllowedError") {
      alert("Kamera izni reddedildi. Chrome ayarlarından izin ver.");
    } else if (error.name === "NotFoundError") {
      alert("Bilgisayarda kamera bulunamadı.");
    } else if (error.name === "NotReadableError") {
      alert("Kamera başka bir uygulama tarafından kullanılıyor.");
    } else {
      alert("Kamera hatası: " + error.message);
    }

    throw error;
  }
}

function closePeer() {
  if (peer) {
    peer.ontrack = null;
    peer.onicecandidate = null;
    peer.close();
    peer = null;
  }

  remoteVideo.srcObject = null;
  remoteVideo.style.display = "none";
  remotePlaceholder.style.display = "flex";
}

function createPeer() {
  closePeer();

  peer = new RTCPeerConnection(rtcConfig);

  localStream.getTracks().forEach(track => {
    peer.addTrack(track, localStream);
  });

  peer.ontrack = event => {
    remoteVideo.srcObject = event.streams[0];
    remoteVideo.style.display = "block";
    remotePlaceholder.style.display = "none";
  };

  peer.onicecandidate = event => {
    if (event.candidate) {
      socket.emit("signal", {
        type: "ice",
        candidate: event.candidate
      });
    }
  };

  peer.onconnectionstatechange = () => {
    if (peer &&
        ["failed", "disconnected"].includes(peer.connectionState)) {
      setStatus("Bağlantı kesildi.");
    }
  };

  return peer;
}

async function startSearch() {
  startBtn.disabled = true;
  startBtn.textContent = "Kamera açılıyor...";

  try {
    await getMedia();

    micBtn.disabled = false;
    cameraBtn.disabled = false;
    nextBtn.disabled = false;
    endBtn.disabled = false;

    enableChat(false);

    closePeer();

    matched = false;

    resetChat("Sana uygun biri aranıyor...");
    setStatus("Yeni biri aranıyor...");

    startBtn.textContent = "Birisi aranıyor...";

    socket.emit("find-partner");

  } catch (error) {
    startBtn.disabled = false;
    startBtn.textContent = "Görüntülü sohbete başla";
    setStatus("Kamera açılamadı.");
  }
}

async function onMatched(data) {
  matched = true;

  setStatus("Bir kişiyle eşleştin!");

  startBtn.textContent = "Sohbet başladı";
  startBtn.disabled = true;

  enableChat(true);

  resetChat("Bağlantı kuruluyor. Merhaba de!");

  createPeer();

  if (data.initiator) {
    try {
      const offer = await peer.createOffer();

      await peer.setLocalDescription(offer);

      socket.emit("signal", {
        type: "offer",
        description: peer.localDescription
      });

    } catch (error) {
      console.error("Offer hatası:", error);
    }
  }
}

socket.on("waiting", () => {
  setStatus("Uygun biri bekleniyor...");
  startBtn.textContent = "Birisi bekleniyor...";
});

socket.on("matched", onMatched);

socket.on("signal", async data => {
  if (!peer || !matched) return;

  try {
    if (data.type === "offer") {
      await peer.setRemoteDescription(data.description);

      const answer = await peer.createAnswer();

      await peer.setLocalDescription(answer);

      socket.emit("signal", {
        type: "answer",
        description: peer.localDescription
      });

    } else if (data.type === "answer") {
      await peer.setRemoteDescription(data.description);

    } else if (data.type === "ice") {
      await peer.addIceCandidate(data.candidate);
    }

  } catch (error) {
    console.error("Bağlantı hatası:", error);
  }
});

socket.on("partner-left", () => {
  matched = false;

  closePeer();
  enableChat(false);

  setStatus("Karşı taraf ayrıldı.");

  resetChat("Karşı taraf sohbetten ayrıldı.");

  startBtn.disabled = false;
  startBtn.textContent = "Yeniden eşleş";
});

socket.on("chat-message", text => {
  addMessage(text);
});

// Sohbeti başlat
startBtn.addEventListener("click", startSearch);

// Sonraki kişi
nextBtn.addEventListener("click", () => {
  if (!localStream) return;

  closePeer();

  matched = false;

  enableChat(false);

  resetChat("Yeni biri aranıyor...");

  setStatus("Yeni biri aranıyor...");

  startBtn.disabled = true;
  startBtn.textContent = "Birisi bekleniyor...";

  socket.emit("next-partner");
});

// Sohbeti bitir
endBtn.addEventListener("click", () => {
  socket.emit("leave");

  matched = false;

  closePeer();

  if (localStream) {
    localStream.getTracks().forEach(track => track.stop());
  }

  localStream = null;

  localVideo.srcObject = null;
  localVideo.style.display = "none";

  localPlaceholder.style.display = "grid";

  micBtn.disabled = true;
  cameraBtn.disabled = true;
  nextBtn.disabled = true;
  endBtn.disabled = true;

  enableChat(false);

  startBtn.disabled = false;
  startBtn.textContent = "Görüntülü sohbete başla";

  setStatus("Sohbet sona erdi.");

  resetChat("Sohbet sona erdi.");
});

// Mikrofon
micBtn.addEventListener("click", () => {
  if (!localStream) return;

  micOn = !micOn;

  localStream.getAudioTracks().forEach(track => {
    track.enabled = micOn;
  });

  micBtn.classList.toggle("active", !micOn);

  micBtn.querySelector("small").textContent =
    micOn ? "Mikrofon" : "Sessiz";
});

// Kamera
cameraBtn.addEventListener("click", () => {
  if (!localStream) return;

  cameraOn = !cameraOn;

  localStream.getVideoTracks().forEach(track => {
    track.enabled = cameraOn;
  });

  cameraBtn.classList.toggle("active", !cameraOn);

  cameraBtn.querySelector("small").textContent =
    cameraOn ? "Kamera" : "Kapalı";
});

// Mesaj gönderme
chatForm.addEventListener("submit", event => {
  event.preventDefault();

  const text = messageInput.value.trim();

  if (!text || !matched) return;

  socket.emit("chat-message", text);

  addMessage(text, true);

  messageInput.value = "";
});

// Sayfadan çıkış
window.addEventListener("beforeunload", () => {
  socket.emit("leave");

  if (localStream) {
    localStream.getTracks().forEach(track => track.stop());
  }
});
