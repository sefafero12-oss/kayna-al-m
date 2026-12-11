const express = require("express");
const http = require("http");
const { Server } = require("socket.io");

const app = express();
const server = http.createServer(app);
const io = new Server(server);
const PORT = process.env.PORT || 3000;

app.use(express.static("public"));

const waiting = [];
const partnerOf = new Map();

function removeFromQueue(id) {
  const i = waiting.indexOf(id);
  if (i !== -1) waiting.splice(i, 1);
}

function disconnectPair(id, notify = true) {
  const partner = partnerOf.get(id);
  if (!partner) return;
  partnerOf.delete(id);
  partnerOf.delete(partner);
  if (notify && io.sockets.sockets.has(partner)) {
    io.to(partner).emit("partner-left");
  }
}

function findPartner(socket) {
  removeFromQueue(socket.id);
  disconnectPair(socket.id);

  let otherId;
  while (waiting.length && !otherId) {
    const candidate = waiting.shift();
    if (candidate !== socket.id && io.sockets.sockets.has(candidate) && !partnerOf.has(candidate)) {
      otherId = candidate;
    }
  }

  if (!otherId) {
    waiting.push(socket.id);
    socket.emit("waiting");
    return;
  }

  partnerOf.set(socket.id, otherId);
  partnerOf.set(otherId, socket.id);
  const initiator = Math.random() < 0.5 ? socket.id : otherId;
  io.to(socket.id).emit("matched", { initiator: socket.id === initiator });
  io.to(otherId).emit("matched", { initiator: otherId === initiator });
}

io.on("connection", (socket) => {
  socket.on("find-partner", () => findPartner(socket));

  socket.on("signal", (payload) => {
    const partner = partnerOf.get(socket.id);
    if (!partner || !payload || !["offer", "answer", "ice"].includes(payload.type)) return;
    io.to(partner).emit("signal", payload);
  });

  socket.on("chat-message", (message) => {
    const partner = partnerOf.get(socket.id);
    if (!partner || typeof message !== "string") return;
    const clean = message.trim().slice(0, 1000);
    if (clean) io.to(partner).emit("chat-message", clean);
  });

  socket.on("next-partner", () => {
    removeFromQueue(socket.id);
    disconnectPair(socket.id);
    findPartner(socket);
  });

  socket.on("leave", () => {
    removeFromQueue(socket.id);
    disconnectPair(socket.id);
  });

  socket.on("disconnect", () => {
    removeFromQueue(socket.id);
    disconnectPair(socket.id);
  });
});

server.listen(PORT, () => console.log(`Kaynasalim is running on port ${PORT}`));
