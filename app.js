const socket = io();
const $ = (id) => document.getElementById(id);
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
let queued = false;
let makingOffer = false;
let micOn = true;
let cameraOn = true;

const rtcConfig = {
  iceServers: [{ urls: "stun:stun.l.google.com:19302" }]
};

function setStatus(text) { statusText.textContent = text; }
function addMessage(text, mine = false, system = false) {
  if (messages.querySelector(".system-message")) messages.innerHTML = "";
  const el = document.createElement("div");
  el.className = system ? "system-message" : `message${mine ? " mine" : ""}`;
  el.textContent = text;
  messages.appendChild(el);
  messages.scrollTop = messages.scrollHeight;
}
function resetChat(text) {
  messages.innerHTML = "";
  addMessage(text, false, true);
}
function setChatEnabled(enabled) {
  messageInput.disabled = !enabled;
  sendBtn.disabled = !enabled;
}
async function getMedia() {
  // Kamera API'si yalnızca güvenli bağlamlarda çalışır (HTTPS veya localhost).
  if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
    throw new Error("Tarayıcı kamera erişimini engelliyor. Siteyi HTTPS üzerinden veya bilgisayarında http://localhost:3000 adresinden aç.");
  }

  if (!localStream) {
    let videoStream;

    // Önce kamera + mikrofonu birlikte dene.
    try {
      localStream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: "user" },
        audio: { echoCancellation: true, noiseSuppression: true }
      });
    } catch (firstError) {
      // Mikrofon bulunamaması/izninin kapalı olması kameranın da açılmasını engellemesin.
      try {
        videoStream = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: "user" },
          audio: false
        });
        localStream = videoStream;
        setStatus("Kamera açık. Mikrofon izni verilmediği için sessiz moddasın.");
      } catch (cameraError) {
        const errors = {
          NotAllowedError: "Kamera izni reddedildi. Chrome adres çubuğundaki site ayarlarından Kamera iznini İzin ver yap.",
          PermissionDeniedError: "Kamera izni reddedildi. Tarayıcı site ayarlarından kamera erişimine izin ver.",
          NotFoundError: "Bilgisayarda kullanılabilir kamera bulunamadı. Kameranın bağlı olduğundan emin ol.",
          DevicesNotFoundError: "Bilgisayarda kullanılabilir kamera bulunamadı.",
          NotReadableError: "Kamera başka bir uygulama tarafından kullanılıyor olabilir. Zoom, Teams veya Kamera uygulamasını kapatıp tekrar dene.",
          TrackStartError: "Kamera başlatılamadı. Başka uygulamaları kapatıp tekrar dene.",
          OverconstrainedError: "Kamera istenen görüntü ayarlarını desteklemiyor. Kamera ayarlarını kontrol et."
        };
        throw new Error(errors[cameraError.name] || errors[firstError.name] || `Kamera açılamadı: ${cameraError.message || cameraError.name}`);
      }
    }

    localVideo.srcObject = localStream;
    localVideo.muted = true;
    localVideo.autoplay = true;
    localVideo.playsInline = true;
    localVideo.style.display = "block";
    localPlaceholder.style.display = "none";
    try { await localVideo.play(); } catch (playError) {
      console.warn("Önizleme otomatik oynatılamadı:", playError);
    }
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
  localStream.getTracks().forEach(track => peer.addTrack(track, localStream));
  peer.ontrack = (event) => {
    remoteVideo.srcObject = event.streams[0];
    remoteVideo.style.display = "block";
    remotePlaceholder.style.display = "none";
  };
  peer.onicecandidate = (event) => {
    if (event.candidate) socket.emit("signal", { type: "ice", candidate: event.candidate });
  };
  peer.onconnectionstatechange = () => {
    if (peer && ["failed", "disconnected"].includes(peer.connectionState)) {
      setStatus("Bağlantı koptu. Sonraki kişiyi deneyebilirsin.");
    }
  };
  return peer;
}
async function startSearch() {
  startBtn.disabled = true;
  startBtn.textContent = "Kamera hazırlanıyor...";
  try {
    await getMedia();
    micBtn.disabled = cameraBtn.disabled = false;
    nextBtn.disabled = endBtn.disabled = false;
    setChatEnabled(false);
    closePeer();
    matched = false;
    queued = true;
    resetChat("Sana uygun biri aranıyor...");
    setStatus("Yeni biri aranıyor");
    startBtn.textContent = "🔎 Birisi aranıyor...";
    socket.emit("find-partner");
  } catch (err) {
    console.error("Kamera başlatma hatası:", err);
    setStatus(err.message || "Kamera açılamadı. Tarayıcı izinlerini kontrol et.");
    startBtn.disabled = false;
    startBtn.textContent = "📹 Görüntülü sohbete başla";
  }
}
async function onMatched({ initiator }) {
  queued = false;
  matched = true;
  setStatus("Bir kişiyle eşleştin");
  startBtn.textContent = "✓ Sohbet başladı";
  startBtn.disabled = true;
  setChatEnabled(true);
  resetChat("Bağlantı kuruluyor. Merhaba de!");
  createPeer();
  if (initiator) {
    try {
      makingOffer = true;
      const offer = await peer.createOffer();
      await peer.setLocalDescription(offer);
      socket.emit("signal", { type: "offer", description: peer.localDescription });
    } catch (e) {
      setStatus("Bağlantı kurulamadı. Sonraki kişiyi deneyebilirsin.");
    } finally { makingOffer = false; }
  }
}
socket.on("waiting", () => {
  queued = true;
  setStatus("Uygun biri bekleniyor...");
  startBtn.textContent = "⏳ Birisi bekleniyor...";
});
socket.on("matched", onMatched);
socket.on("signal", async (data) => {
  if (!peer || !matched) return;
  try {
    if (data.type === "offer") {
      await peer.setRemoteDescription(data.description);
      const answer = await peer.createAnswer();
      await peer.setLocalDescription(answer);
      socket.emit("signal", { type: "answer", description: peer.localDescription });
    } else if (data.type === "answer") {
      await peer.setRemoteDescription(data.description);
    } else if (data.type === "ice" && data.candidate) {
      await peer.addIceCandidate(data.candidate);
    }
  } catch (e) { console.error("WebRTC signaling error:", e); }
});
socket.on("partner-left", () => {
  matched = false;
  closePeer();
  setChatEnabled(false);
  setStatus("Karşı taraf sohbetten ayrıldı");
  resetChat("Karşı taraf ayrıldı. Sonraki kişiyi arayabilirsin.");
  startBtn.disabled = false;
  startBtn.textContent = "🔎 Yeniden eşleş";
});
socket.on("chat-message", text => addMessage(text));

startBtn.addEventListener("click", startSearch);
nextBtn.addEventListener("click", () => {
  if (!localStream) return;
  closePeer();
  matched = false;
  queued = true;
  setChatEnabled(false);
  resetChat("Yeni biri aranıyor...");
  setStatus("Yeni biri aranıyor");
  startBtn.disabled = true;
  startBtn.textContent = "⏳ Birisi bekleniyor...";
  socket.emit("next-partner");
});
endBtn.addEventListener("click", () => {
  socket.emit("leave");
  matched = queued = false;
  closePeer();
  if (localStream) localStream.getTracks().forEach(t => t.stop());
  localStream = null;
  localVideo.srcObject = null;
  localVideo.style.display = "none";
  localPlaceholder.style.display = "grid";
  micBtn.disabled = cameraBtn.disabled = nextBtn.disabled = endBtn.disabled = true;
  setChatEnabled(false);
  startBtn.disabled = false;
  startBtn.textContent = "📹 Görüntülü sohbete başla";
  setStatus("Sohbet sona erdi");
  resetChat("Sohbet sona erdi. İstersen yeniden başlayabilirsin.");
});
micBtn.addEventListener("click", () => {
  if (!localStream) return;
  micOn = !micOn;
  localStream.getAudioTracks().forEach(t => t.enabled = micOn);
  micBtn.classList.toggle("active", !micOn);
  micBtn.querySelector("small").textContent = micOn ? "Mikrofon" : "Sessiz";
});
cameraBtn.addEventListener("click", () => {
  if (!localStream) return;
  cameraOn = !cameraOn;
  localStream.getVideoTracks().forEach(t => t.enabled = cameraOn);
  cameraBtn.classList.toggle("active", !cameraOn);
  cameraBtn.querySelector("small").textContent = cameraOn ? "Kamera" : "Kapalı";
});
chatForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const text = messageInput.value.trim();
  if (!text || !matched) return;
  socket.emit("chat-message", text);
  addMessage(text, true);
  messageInput.value = "";
});
window.addEventListener("beforeunload", () => {
  socket.emit("leave");
  if (localStream) localStream.getTracks().forEach(t => t.stop());
});
