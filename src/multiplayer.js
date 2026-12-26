import { io } from "socket.io-client";

const MAPS = [
  "Amusement Park", "High School", "Forest Camp", "Restaurant",
  "Shopping Mall", "Hotel", "Abandoned High-Rise", "Subway Station"
];

const css = `
#nf-lobby{position:fixed;inset:0;z-index:10000;display:none;align-items:center;justify-content:center;padding:16px;background:rgba(3,5,8,.94);color:#e8edf2;font:12px/1.5 "IBM Plex Mono",monospace;overflow:auto}
#nf-lobby *{box-sizing:border-box}#nf-lobby .panel{width:min(720px,100%);max-height:92dvh;overflow:auto;border:1px solid #48515a;background:linear-gradient(145deg,#151a20,#090c10);padding:20px;box-shadow:0 24px 80px #000b}
#nf-lobby h2{font-size:20px;letter-spacing:3px;margin:0 0 4px}#nf-lobby .muted{color:#8f9aa5;font-size:10px;letter-spacing:1px}
#nf-lobby .row{display:flex;gap:8px;flex-wrap:wrap;margin:12px 0}#nf-lobby input,#nf-lobby select{min-width:0;flex:1;background:#080b0f;border:1px solid #39434c;color:#fff;padding:12px;font:inherit}
#nf-lobby button{background:#202a33;border:1px solid #63717d;color:#f5f7f9;padding:11px 13px;font:inherit;letter-spacing:1px;cursor:pointer}
#nf-lobby button.primary{background:#7d252c;border-color:#b14a51}#nf-lobby button:disabled{opacity:.35}
#nf-lobby .maps{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px;margin:10px 0}
#nf-lobby .maps button{text-align:left;font-size:10px;padding:10px}#nf-lobby .maps button.selected{border-color:#d15b63;background:#3a1c22}
#nf-lobby .players{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px;margin:10px 0}
#nf-lobby .player{padding:9px;border:1px solid #303a43;background:#0d1217;display:flex;justify-content:space-between;gap:8px}
#nf-lobby .ready{color:#83d6a0}#nf-lobby .not-ready{color:#d39b75}#nf-lobby .status{min-height:20px;color:#e3a7aa;margin-top:8px}
#nf-lobby .top{display:flex;justify-content:space-between;gap:12px;align-items:flex-start}#nf-lobby .close{background:transparent}
@media(max-width:520px){#nf-lobby .panel{padding:14px}#nf-lobby .players{grid-template-columns:1fr}#nf-lobby .maps{grid-template-columns:1fr 1fr}}
`;

export function initMultiplayer() {
  const attackButton = document.createElement("button");
  attackButton.id = "nf-killer-attack";
  attackButton.type = "button";
  attackButton.textContent = "ATTACK";
  attackButton.style.cssText = "display:none;position:fixed;right:22px;bottom:128px;z-index:9000;padding:17px 22px;background:#741e27;border:1px solid #d45b65;color:#fff;font:700 12px monospace;letter-spacing:2px;border-radius:50%;box-shadow:0 4px 24px #0009;touch-action:manipulation";
  document.body.append(attackButton);
  attackButton.addEventListener("click", () => {
    if (!socket?.connected || role !== "KILLER" || !latestSnapshot) return;
    const self = latestSnapshot.find(p => p.id === socket.id);
    if (!self) return;
    let target = null, best = 2.25;
    for (const p of latestSnapshot) {
      if (p.id === socket.id || p.eliminated || p.escaped || !p.alive) continue;
      const d = Math.hypot(self.position.x-p.position.x,self.position.y-p.position.y,self.position.z-p.position.z);
      if (d < best) { best = d; target = p.id; }
    }
    if (target) socket.emit("killer:attack", { targetId: target });
    else say("No survivor in melee range.");
  });

  const style = document.createElement("style");
  style.textContent = css;
  document.head.append(style);

  const root = document.createElement("section");
  root.id = "nf-lobby";
  root.innerHTML = `
    <div class="panel">
      <div class="top"><div><h2>NIGHTFALL // MULTIPLAYER</h2><div class="muted">1 KILLER · 7 SURVIVORS · MAX 8 PLAYERS</div></div><button class="close" data-action="close">✕</button></div>
      <div class="row"><input id="nf-server" aria-label="Server URL" placeholder="Server URL (e.g. https://your-server)" /><input id="nf-name" maxlength="20" placeholder="Player name" /></div>
      <div class="row"><button class="primary" data-action="create">CREATE ROOM</button><input id="nf-room-code" maxlength="8" placeholder="ROOM CODE" /><button data-action="join">JOIN</button></div>
      <div class="muted">ROOM <b id="nf-room-label">—</b> · <span id="nf-count">0/8 PLAYERS</span></div>
      <div class="players" id="nf-players"></div>
      <div class="muted">VOTE FOR A MAP</div><div class="maps" id="nf-maps"></div>
      <div class="row"><button data-action="solo">SOLO MISSION</button><button class="primary" data-action="ready" disabled>READY</button><button data-action="force" disabled>FORCE START (TEST)</button><button data-action="leave">LEAVE ROOM</button></div>
      <div class="status" id="nf-status" role="status" aria-live="polite">Connect to the multiplayer server to create or join a room.</div>
    </div>`;
  document.body.append(root);

  const $ = selector => root.querySelector(selector);
  const serverInput = $("#nf-server");
  const nameInput = $("#nf-name");
  const status = $("#nf-status");
  const startButton = document.querySelector("#start");
  let socket = null, roomId = null, isHost = false, ready = false, role = null, inventory = [];
  let lastInputAt = 0, latestSnapshot = null;

  const storedServer = localStorage.getItem("nightfall.serverUrl") || "";
  serverInput.value = storedServer;
  nameInput.value = localStorage.getItem("nightfall.playerName") || "Player";

  function say(message) { status.textContent = message; }
  function show() { root.style.display = "flex"; }
  function hide() { root.style.display = "none"; }
  function serverUrl() {
    const value = serverInput.value.trim();
    try { return new URL(value).origin; } catch { return ""; }
  }
  function connect() {
    const url = serverUrl();
    if (!url) { say("Enter a valid server URL."); return false; }
    localStorage.setItem("nightfall.serverUrl", url);
    localStorage.setItem("nightfall.playerName", nameInput.value.trim());
    if (socket?.connected) return true;
    if (socket) socket.disconnect();
    socket = io(url, { transports: ["websocket", "polling"], reconnection: true, timeout: 10000 });
    socket.on("connect", () => say("Connected. Create a room or enter a room code."));
    socket.on("connect_error", error => say("Connection failed: " + error.message));
    socket.on("disconnect", () => say("Disconnected from server. Reconnecting…"));
    socket.on("server:error", data => say(data?.message || "Server error."));
    socket.on("lobby:update", renderLobby);
    socket.on("match:started", data => {
      role = data.yourRole;
      attackButton.style.display = role === "KILLER" ? "block" : "none";
      inventory = Array.isArray(data.yourInventory) ? data.yourInventory : [];
      latestSnapshot = data.players;
      hide();
      window.dispatchEvent(new CustomEvent("nightfall:match-started", { detail: data }));
      say("Match started. Your role: " + role);
    });
    socket.on("inventory:update", data => {
      inventory = Array.isArray(data?.inventory) ? data.inventory : [];
      window.dispatchEvent(new CustomEvent("nightfall:inventory", { detail: { inventory } }));
    });
    socket.on("state:snapshot", data => {
      latestSnapshot = data.players;
      window.dispatchEvent(new CustomEvent("nightfall:state", { detail: data }));
    });
    socket.on("match:update", data => window.dispatchEvent(new CustomEvent("nightfall:match-update", { detail: data })));
    socket.on("player:eliminated", data => window.dispatchEvent(new CustomEvent("nightfall:player-eliminated", { detail: data })));
    socket.on("player:escaped", data => window.dispatchEvent(new CustomEvent("nightfall:player-escaped", { detail: data })));
    socket.on("exit:unlocked", data => window.dispatchEvent(new CustomEvent("nightfall:exit-unlocked", { detail: data })));
    socket.on("match:ended", data => {
      attackButton.style.display = "none";
      window.dispatchEvent(new CustomEvent("nightfall:match-ended", { detail: data }));
      say("MATCH ENDED — " + data.winner + " WINS");
      show();
    });
    socket.on("puzzle:result", data => window.dispatchEvent(new CustomEvent("nightfall:puzzle-result", { detail: data })));
    return true;
  }

  function renderLobby(data) {
    roomId = data.roomId;
    isHost = data.hostId === socket?.id;
    $("#nf-room-label").textContent = roomId;
    $("#nf-count").textContent = data.playerCount + "/8 PLAYERS";
    $("#nf-players").innerHTML = data.players.map(p =>
      `<div class="player"><span>${escapeHtml(p.name)} ${p.isHost ? "★" : ""}</span><b class="${p.ready ? "ready" : "not-ready"}">${p.ready ? "READY" : "WAITING"}</b></div>`
    ).join("");
    $("#nf-maps").innerHTML = data.maps.map(m =>
      `<button data-map="${escapeHtml(m.name)}">${escapeHtml(m.name)} <span class="muted">· ${m.votes} votes</span></button>`
    ).join("");
    $("#nf-maps").querySelectorAll("[data-map]").forEach(button => button.addEventListener("click", () => {
      socket.emit("map:vote", { map: button.dataset.map });
    }));
    $("[data-action=ready]").disabled = !roomId || data.status !== "lobby";
    $("[data-action=ready]").textContent = ready ? "CANCEL READY" : "READY";
    $("[data-action=force]").disabled = !isHost || data.playerCount < 2 || data.status !== "lobby";
  }

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
  }

  function emitWithAck(event, payload) {
    if (!socket?.connected) { say("Not connected to server."); return; }
    socket.emit(event, payload, response => {
      if (response?.error) say(response.error);
      else if (response?.roomId) { roomId = response.roomId; say("Room created/joined: " + roomId); }
    });
  }

  startButton?.addEventListener("click", () => { show(); });
  root.addEventListener("click", event => {
    const button = event.target.closest("button[data-action]");
    if (!button) return;
    switch (button.dataset.action) {
      case "close": hide(); break;
      case "solo": hide(); window.dispatchEvent(new CustomEvent("nightfall:solo-start")); break;
      case "create": {
        if (connect()) {
          const action = () => emitWithAck("room:create", { name: nameInput.value.trim() || "Player" });
          if (socket.connected) action(); else socket.once("connect", action);
        }
        break;
      }
      case "join": {
        if (connect()) {
          const action = () => emitWithAck("room:join", { roomId: $("#nf-room-code").value, name: nameInput.value.trim() || "Player" });
          if (socket.connected) action(); else socket.once("connect", action);
        }
        break;
      }
      case "ready":
        ready = !ready;
        socket?.emit("player:ready", { ready });
        button.textContent = ready ? "CANCEL READY" : "READY";
        break;
      case "force":
        socket?.emit("match:force-start", response => { if (response?.error) say(response.error); });
        break;
      case "leave":
        socket?.emit("room:leave");
        roomId = null; ready = false; isHost = false;
        $("#nf-room-label").textContent = "—"; $("#nf-players").innerHTML = "";
        $("#nf-maps").innerHTML = ""; say("You left the room.");
        break;
    }
  });

  return {
    sendInput(data) {
      if (!socket?.connected || !roomId || !role) return;
      const now = performance.now();
      if (now - lastInputAt < 40) return;
      lastInputAt = now;
      socket.volatile.emit("player:input", data);
    },
    sendAttack(targetId) { if (socket?.connected && role === "KILLER") socket.emit("killer:attack", { targetId }); },
    pickupItem(itemId) { if (socket?.connected) socket.emit("item:pickup", { itemId }); },
    installObjective(itemType) { if (socket?.connected) socket.emit("objective:install", { itemType }); },
    solvePuzzle(answer) { if (socket?.connected) socket.emit("puzzle:solve", { answer }); },
    completeRelay(relayIndex, callback = () => {}) { if (socket?.connected) socket.emit("facility:relay-complete", { relayIndex }, callback); else callback({ error: "Not connected to the multiplayer server." }); },
    collectKeycard(callback = () => {}) { if (socket?.connected) socket.emit("facility:keycard-pickup", {}, callback); else callback({ error: "Not connected to the multiplayer server." }); },
    rescueMikhail(callback = () => {}) { if (socket?.connected) socket.emit("facility:mikhail-rescue", {}, callback); else callback({ error: "Not connected to the multiplayer server." }); },
    confirmMikhailSacrifice(callback = () => {}) { if (socket?.connected) socket.emit("facility:mikhail-sacrifice", {}, callback); else callback({ error: "Not connected to the multiplayer server." }); },
    escape(callback = () => {}) { if (socket?.connected) socket.emit("survivor:escape", {}, callback); else callback({ error: "Not connected to the multiplayer server." }); },
    getRole() { return role; },
    getSocketId() { return socket?.id || null; },
    getLatestSnapshot() { return latestSnapshot; },
    getInventory() { return [...inventory]; },
    isInMatch() { return Boolean(socket?.connected && roomId && role); },
    showLobby: show
  };
}
