import "dotenv/config";
import express from "express";
import cors from "cors";
import { createServer } from "node:http";
import { randomInt, randomUUID } from "node:crypto";
import { Server } from "socket.io";

const app = express();
const httpServer = createServer(app);
const PORT = Number(process.env.PORT || 3000);
const CLIENT_ORIGIN = (process.env.CLIENT_ORIGIN || "*").split(",").map(v => v.trim());
const TICK_RATE = 25;
const TICK_MS = 1000 / TICK_RATE;
const MAX_PLAYERS = 8;
const MIN_PLAYERS = 2;
const ATTACK_RANGE = 2.25;
const ATTACK_COOLDOWN_MS = 1100;
const PUZZLE_CODE = String(process.env.PUZZLE_CODE || "NIGHTFALL").toUpperCase();

app.use(cors({ origin: CLIENT_ORIGIN.includes("*") ? "*" : CLIENT_ORIGIN }));
app.use(express.json({ limit: "16kb" }));

const io = new Server(httpServer, {
  cors: { origin: CLIENT_ORIGIN.includes("*") ? "*" : CLIENT_ORIGIN, methods: ["GET", "POST"] },
  transports: ["websocket", "polling"],
  pingInterval: 25000,
  pingTimeout: 20000
});

// Only expose the level that is actually built and playable in the current client.
const MAPS = ["Research Facility 01"];
const MAP_CONFIG = {
  "Research Facility 01": {
    killerSpawn: { x: 0, y: 1.68, z: 2 },
    survivorSpawns: [
      { x: 2.2, y: 1.68, z: 2 }, { x: -2.2, y: 1.68, z: 2 },
      { x: 2.2, y: 1.68, z: -6 }, { x: -2.2, y: 1.68, z: -6 },
      { x: 2.2, y: 1.68, z: -16 }, { x: -2.2, y: 1.68, z: -26 },
      { x: 0, y: 1.68, z: -38 }
    ],
    relayPositions: [
      { x: -2.45, y: 1.68, z: -9 },
      { x: 2.45, y: 1.68, z: -22 },
      { x: -2.45, y: 1.68, z: -35 }
    ],
    keycardPosition: { x: 8.35, y: 1.68, z: -13.1 },
    mikhailPosition: { x: 9.55, y: 1.68, z: -43.1 },
    exitPosition: { x: 0, y: 1.68, z: -50.35 }
  }
};

const rooms = new Map();
const socketRooms = new Map();

const id = () => randomUUID().slice(0, 8).toUpperCase();
const finite = n => typeof n === "number" && Number.isFinite(n);
const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

function newPlayer(socketId, name) {
  return {
    id: socketId,
    name: String(name || "Player").replace(/[<>]/g, "").trim().slice(0, 20) || "Player",
    ready: false, role: null, alive: true, escaped: false, eliminated: false,
    position: { x: 0, y: 1.68, z: 0 }, rotation: { yaw: 0, pitch: 0 },
    movement: "idle", flashlight: false, inventory: [],
    lastInputAt: Date.now(), lastAttackAt: 0, lastVotedMap: null
  };
}

function roomFor(socket) {
  const roomId = socketRooms.get(socket.id);
  return roomId ? rooms.get(roomId) : null;
}

function safePlayer(p, revealRole = false) {
  const result = {
    id: p.id, name: p.name, ready: p.ready, alive: p.alive,
    escaped: p.escaped, eliminated: p.eliminated,
    position: { ...p.position }, rotation: { ...p.rotation },
    movement: p.movement, flashlight: p.flashlight
  };
  if (revealRole) result.role = p.role;
  return result;
}

function lobbyPayload(room) {
  const voteCounts = Object.fromEntries(MAPS.map(map => [map, 0]));
  for (const map of room.votes.values()) voteCounts[map]++;
  return {
    roomId: room.id, hostId: room.hostId, status: room.status,
    players: [...room.players.values()].map(p => ({
      id: p.id, name: p.name, ready: p.ready, isHost: p.id === room.hostId
    })),
    maps: MAPS.map(name => ({ name, votes: voteCounts[name] })),
    selectedMap: room.selectedMap, playerCount: room.players.size, maxPlayers: MAX_PLAYERS
  };
}

function broadcastLobby(room) {
  io.to(room.id).emit("lobby:update", lobbyPayload(room));
}

function emitError(socket, message) {
  socket.emit("server:error", { message });
}

function createRoom(host) {
  const room = {
    id: id(), hostId: host.id, status: "lobby",
    players: new Map([[host.id, host]]), votes: new Map(),
    selectedMap: null, matchId: null, items: [],
    objectives: { fuseInstalled: false, keycardInstalled: false, puzzleCompleted: false },
    facility: { relays: [false, false, false], keycardCollected: false, mikhailRescued: false, mikhailSacrificed: false },
    exit: { status: "locked" }, createdAt: Date.now()
  };
  rooms.set(room.id, room);
  return room;
}

function startMatch(room, force = false) {
  if (room.status !== "lobby" || room.players.size < MIN_PLAYERS) return false;
  const players = [...room.players.values()];
  if (!force && (players.length !== MAX_PLAYERS || !players.every(p => p.ready))) return false;

  const counts = Object.fromEntries(MAPS.map(map => [map, 0]));
  for (const vote of room.votes.values()) counts[vote]++;
  const highest = Math.max(...Object.values(counts));
  const tied = MAPS.filter(map => counts[map] === highest && highest > 0);
  room.selectedMap = tied.length ? tied[randomInt(tied.length)] : MAPS[randomInt(MAPS.length)];

  const config = MAP_CONFIG[room.selectedMap];
  const killerIndex = randomInt(players.length);
  room.matchId = randomUUID();
  room.status = "playing";
  room.objectives = { fuseInstalled: false, keycardInstalled: false, puzzleCompleted: false };
  room.facility = { relays: [false, false, false], keycardCollected: false, mikhailRescued: false, mikhailSacrificed: false };
  room.exit = { status: "locked" };
  room.items = [];

  players.forEach((p, index) => {
    p.role = index === killerIndex ? "KILLER" : "SURVIVOR";
    p.alive = true; p.escaped = false; p.eliminated = false; p.ready = false;
    p.inventory = []; p.lastAttackAt = 0;
    p.position = { ...(p.role === "KILLER"
      ? config.killerSpawn
      : config.survivorSpawns[index > killerIndex ? index - 1 : index]) };
    p.rotation = { yaw: 0, pitch: 0 }; p.movement = "idle"; p.flashlight = false;
    p.lastInputAt = Date.now();
  });

  // Reveal only the recipient's own role. Other players' roles stay private until match end.
  for (const p of players) {
    io.to(p.id).emit("match:started", {
      matchId: room.matchId, map: room.selectedMap, yourRole: p.role,
      players: players.map(other => safePlayer(other, false)),
      yourInventory: [...p.inventory],
      items: room.items.map(({ id, type, position }) => ({ id, type, position })),
      objectives: { ...room.objectives }, facility: { ...room.facility, relays: [...room.facility.relays] }, exit: { ...room.exit }
    });
  }
  broadcastLobby(room);
  return true;
}

function maybeUnlockExit(room) {
  const o = room.objectives;
  if (room.facility.relays.every(Boolean) && room.facility.keycardCollected && room.exit.status !== "unlocked") {
    room.exit.status = "unlocked";
    io.to(room.id).emit("exit:unlocked", { status: "unlocked" });
    io.to(room.id).emit("match:update", matchPayload(room));
  }
}

function matchPayload(room) {
  return {
    matchId: room.matchId, map: room.selectedMap,
    players: [...room.players.values()].map(p => safePlayer(p, false)),
    objectives: { ...room.objectives }, facility: { ...room.facility, relays: [...room.facility.relays] }, exit: { ...room.exit },
    items: room.items.map(({ id, type, position, collected }) => ({ id, type, position, collected }))
  };
}

function finishMatch(room, winner, reason) {
  if (room.status !== "playing") return;
  room.status = "finished";
  io.to(room.id).emit("match:ended", {
    winner, reason, map: room.selectedMap,
    players: [...room.players.values()].map(p => safePlayer(p, true))
  });
  for (const p of room.players.values()) p.ready = false;
  broadcastLobby(room);
  setTimeout(() => {
    if (rooms.get(room.id) === room && room.status === "finished") {
      for (const p of room.players.values()) socketRooms.delete(p.id);
      io.in(room.id).socketsLeave(room.id);
      rooms.delete(room.id);
    }
  }, 30000).unref?.();
}

function checkWin(room) {
  const survivors = [...room.players.values()].filter(p => p.role === "SURVIVOR");
  if (survivors.length && survivors.every(p => p.eliminated)) {
    finishMatch(room, "KILLER", "ALL_SURVIVORS_ELIMINATED");
    return;
  }
  if (survivors.some(p => p.escaped) && survivors.every(p => p.eliminated || p.escaped)) {
    finishMatch(room, "SURVIVORS", "ALL_REMAINING_SURVIVORS_ESCAPED");
  }
}

function leaveRoom(socket, disconnected = false) {
  const room = roomFor(socket);
  if (!room) return;
  const player = room.players.get(socket.id);
  room.players.delete(socket.id);
  room.votes.delete(socket.id);
  socketRooms.delete(socket.id);
  if (!disconnected) socket.leave(room.id);

  if (room.players.size === 0) {
    rooms.delete(room.id);
    return;
  }
  if (room.hostId === socket.id) room.hostId = room.players.keys().next().value;

  if (room.status === "playing" && player) {
    if (player.role === "SURVIVOR") player.eliminated = true;
    if (player.role === "KILLER") {
      finishMatch(room, "SURVIVORS", "KILLER_DISCONNECTED");
      return;
    }
    checkWin(room);
  }
  broadcastLobby(room);
}

app.get("/", (_req, res) => res.json({
  name: "PROJECT NIGHTFALL Multiplayer",
  status: "online", tickRate: TICK_RATE, maxPlayers: MAX_PLAYERS,
  maps: MAPS
}));
app.get("/health", (_req, res) => res.json({ status: "healthy", rooms: rooms.size }));
app.get("/rooms", (_req, res) => res.json([...rooms.values()]
  .filter(r => r.status === "lobby")
  .map(r => ({ roomId: r.id, players: r.players.size, maxPlayers: MAX_PLAYERS }))));

io.on("connection", socket => {
  socket.emit("server:connected", { id: socket.id, tickRate: TICK_RATE });

  socket.on("room:create", (payload = {}, ack = () => {}) => {
    if (roomFor(socket)) return ack({ error: "Already in a room" });
    const room = createRoom(newPlayer(socket.id, payload.name));
    socketRooms.set(socket.id, room.id); socket.join(room.id);
    ack({ success: true, roomId: room.id }); broadcastLobby(room);
  });

  socket.on("room:join", (payload = {}, ack = () => {}) => {
    const room = rooms.get(String(payload.roomId || "").trim().toUpperCase());
    if (!room || room.status !== "lobby") return ack({ error: "Room unavailable" });
    if (roomFor(socket)) return ack({ error: "Already in a room" });
    if (room.players.size >= MAX_PLAYERS) return ack({ error: "Room is full" });
    room.players.set(socket.id, newPlayer(socket.id, payload.name));
    socketRooms.set(socket.id, room.id); socket.join(room.id);
    ack({ success: true, roomId: room.id }); broadcastLobby(room);
  });

  socket.on("room:leave", () => leaveRoom(socket));

  socket.on("player:ready", payload => {
    const room = roomFor(socket);
    if (!room || room.status !== "lobby") return;
    const player = room.players.get(socket.id);
    player.ready = Boolean(payload?.ready);
    broadcastLobby(room);
    if (room.players.size === MAX_PLAYERS && [...room.players.values()].every(p => p.ready)) {
      startMatch(room, false);
    }
  });

  socket.on("map:vote", payload => {
    const room = roomFor(socket);
    if (!room || room.status !== "lobby" || !MAPS.includes(payload?.map)) return;
    room.votes.set(socket.id, payload.map);
    broadcastLobby(room);
  });

  socket.on("match:force-start", (payloadOrAck, maybeAck) => {
    const ack = typeof payloadOrAck === "function" ? payloadOrAck : maybeAck;
    const room = roomFor(socket);
    if (!room || room.hostId !== socket.id) return;
    if (!startMatch(room, true)) emitError(socket, "At least two players are required.");
    else if (typeof ack === "function") ack({ success: true });
  });

  socket.on("player:input", payload => {
    const room = roomFor(socket);
    if (!room || room.status !== "playing") return;
    const p = room.players.get(socket.id);
    if (!p || !p.alive || p.escaped || p.eliminated) return;
    const now = Date.now();
    // Client sends input every 40 ms. Ignore faster packets instead of letting
    // packet spam repeatedly refresh the movement allowance.
    const sinceLastInput = now - p.lastInputAt;
    if (sinceLastInput < 20) return;
    const elapsed = clamp(sinceLastInput / 1000, 0, 0.25);
    const position = payload?.position;
    const movement = payload?.movement;
    const allowed = ["idle", "walking", "sprinting", "crouching", "hiding"];
    if (!position || !finite(position.x) || !finite(position.y) || !finite(position.z) || !allowed.includes(movement)) return;

    // Research Facility 01 is a single-level map. Keep players inside its
    // playable envelope and prevent flying/vertical position spoofing.
    if (position.x < -14 || position.x > 14 || position.z < -56 || position.z > 6 ||
        position.y < 1.2 || position.y > 2.1) return;

    const speed = { idle: 0.4, walking: 4.8, sprinting: 7.2, crouching: 2.1, hiding: 0 }[movement];
    const maxDistance = speed * elapsed + 0.08;
    const proposed = { x: position.x, y: position.y, z: position.z };
    const delta = dist(p.position, proposed);
    if (delta > maxDistance) return;
    p.position = proposed;
    if (payload.rotation && finite(payload.rotation.yaw) && finite(payload.rotation.pitch)) {
      p.rotation = {
        yaw: clamp(payload.rotation.yaw, -Math.PI * 4, Math.PI * 4),
        pitch: clamp(payload.rotation.pitch, -Math.PI / 2, Math.PI / 2)
      };
    }
    p.movement = movement;
    if (typeof payload.flashlight === "boolean") p.flashlight = payload.flashlight;
    p.lastInputAt = now;
  });

  socket.on("killer:attack", payload => {
    const room = roomFor(socket);
    if (!room || room.status !== "playing") return;
    const killer = room.players.get(socket.id);
    const target = room.players.get(payload?.targetId);
    if (!killer || killer.role !== "KILLER" || !killer.alive) return;
    if (!target || target.role !== "SURVIVOR" || !target.alive || target.escaped || target.eliminated) return;
    const now = Date.now();
    if (now - killer.lastAttackAt < ATTACK_COOLDOWN_MS) return;
    if (dist(killer.position, target.position) > ATTACK_RANGE) return;
    killer.lastAttackAt = now;
    target.alive = false; target.eliminated = true; target.movement = "idle";
    io.to(room.id).emit("player:eliminated", { playerId: target.id, killerId: killer.id });
    checkWin(room);
  });

  socket.on("facility:relay-complete", (payload = {}, ack = () => {}) => {
    const room = roomFor(socket);
    const p = room?.players.get(socket.id);
    const index = Number(payload.relayIndex);
    if (!room || room.status !== "playing" || !p || p.role !== "SURVIVOR" || !p.alive || p.escaped || p.eliminated) {
      return ack({ error: "Only active Survivors can restore facility relays." });
    }
    if (!Number.isInteger(index) || index < 0 || index >= 3) return ack({ error: "Invalid relay." });
    if (room.facility.relays[index]) return ack({ success: true, alreadyComplete: true, facility: room.facility });
    if (dist(p.position, MAP_CONFIG[room.selectedMap].relayPositions[index]) > 3.5) {
      return ack({ error: "Move closer to the relay before completing it." });
    }
    room.facility.relays[index] = true;
    ack({ success: true, facility: { ...room.facility, relays: [...room.facility.relays] } });
    maybeUnlockExit(room);
    io.to(room.id).emit("match:update", matchPayload(room));
  });

  socket.on("facility:keycard-pickup", (_payload = {}, ack = () => {}) => {
    const room = roomFor(socket);
    const p = room?.players.get(socket.id);
    if (!room || room.status !== "playing" || !p || p.role !== "SURVIVOR" || !p.alive || p.escaped || p.eliminated) {
      return ack({ error: "Only active Survivors can collect the access card." });
    }
    if (dist(p.position, MAP_CONFIG[room.selectedMap].keycardPosition) > 2.8) {
      return ack({ error: "Move closer to the access card." });
    }
    room.facility.keycardCollected = true;
    ack({ success: true });
    maybeUnlockExit(room);
    io.to(room.id).emit("match:update", matchPayload(room));
  });

  socket.on("facility:mikhail-rescue", (_payload = {}, ack = () => {}) => {
    const room = roomFor(socket);
    const p = room?.players.get(socket.id);
    if (!room || room.status !== "playing" || !p || p.role !== "SURVIVOR" || !p.alive || p.escaped || p.eliminated) {
      return ack({ error: "Only active Survivors can rescue Dr. Mikhail." });
    }
    if (dist(p.position, MAP_CONFIG[room.selectedMap].mikhailPosition) > 3.2) {
      return ack({ error: "Move closer to the cryogenic capsule." });
    }
    room.facility.mikhailRescued = true;
    ack({ success: true });
    io.to(room.id).emit("match:update", matchPayload(room));
  });

  socket.on("facility:mikhail-sacrifice", (_payload = {}, ack = () => {}) => {
    const room = roomFor(socket);
    const p = room?.players.get(socket.id);
    if (!room || room.status !== "playing" || !p || p.role !== "SURVIVOR" || !p.alive || !room.facility.mikhailRescued) {
      return ack({ error: "Dr. Mikhail has not been rescued in this match." });
    }
    if (dist(p.position, MAP_CONFIG[room.selectedMap].exitPosition) > 5) {
      return ack({ error: "The sacrifice can only be confirmed at the facility exit." });
    }
    room.facility.mikhailSacrificed = true;
    ack({ success: true });
    io.to(room.id).emit("match:update", matchPayload(room));
  });

  socket.on("item:pickup", payload => {
    const room = roomFor(socket);
    if (!room || room.status !== "playing") return;
    const p = room.players.get(socket.id);
    const item = room.items.find(i => i.id === payload?.itemId);
    if (!p || p.role !== "SURVIVOR" || !p.alive || !item || item.collected) return;
    if (dist(p.position, item.position) > 2.5) return;
    item.collected = true; p.inventory.push(item.type);
    socket.emit("inventory:update", { inventory: [...p.inventory] });
    io.to(room.id).emit("item:collected", { itemId: item.id, itemType: item.type, playerId: p.id });
    io.to(room.id).emit("match:update", matchPayload(room));
  });

  socket.on("objective:install", payload => {
    const room = roomFor(socket);
    if (!room || room.status !== "playing") return;
    const p = room.players.get(socket.id);
    const type = payload?.itemType;
    if (!p || p.role !== "SURVIVOR" || !p.alive || !["fuse", "keycard"].includes(type)) return;
    if (!p.inventory.includes(type) || dist(p.position, MAP_CONFIG[room.selectedMap].objectivePosition) > 3) return;
    const key = type === "fuse" ? "fuseInstalled" : "keycardInstalled";
    if (room.objectives[key]) return;
    room.objectives[key] = true; p.inventory = p.inventory.filter(v => v !== type);
    socket.emit("inventory:update", { inventory: [...p.inventory] });
    maybeUnlockExit(room); io.to(room.id).emit("match:update", matchPayload(room));
  });

  socket.on("puzzle:solve", payload => {
    const room = roomFor(socket);
    if (!room || room.status !== "playing") return;
    const p = room.players.get(socket.id);
    if (!p || p.role !== "SURVIVOR" || !p.alive ||
        dist(p.position, MAP_CONFIG[room.selectedMap].objectivePosition) > 3) return;
    const success = typeof payload?.answer === "string" &&
      payload.answer.length <= 32 && payload.answer.toUpperCase() === PUZZLE_CODE;
    if (success) {
      room.objectives.puzzleCompleted = true;
      maybeUnlockExit(room);
      io.to(room.id).emit("match:update", matchPayload(room));
    }
    socket.emit("puzzle:result", { success });
  });

  socket.on("survivor:escape", (payload, ack = () => {}) => {
    const room = roomFor(socket);
    if (!room || room.status !== "playing" || room.exit.status !== "unlocked") return ack({ error: "The facility exit is still locked." });
    const p = room.players.get(socket.id);
    if (!p || p.role !== "SURVIVOR" || !p.alive || p.escaped || p.eliminated) return ack({ error: "This Survivor cannot escape." });
    if (!room.facility.mikhailSacrificed) return ack({ error: "Dr. Mikhail must complete his sacrifice first." });
    if (dist(p.position, MAP_CONFIG[room.selectedMap].exitPosition) > 5) return ack({ error: "Reach the marked facility exit." });
    p.escaped = true; p.alive = false; p.movement = "idle";
    ack({ success: true });
    io.to(room.id).emit("player:escaped", { playerId: p.id });
    io.to(room.id).emit("match:update", matchPayload(room));
    checkWin(room);
  });

  socket.on("disconnect", () => leaveRoom(socket, true));
});

setInterval(() => {
  for (const room of rooms.values()) {
    if (room.status !== "playing") continue;
    io.to(room.id).volatile.emit("state:snapshot", {
      matchId: room.matchId, timestamp: Date.now(),
      players: [...room.players.values()].map(p => safePlayer(p, false))
    });
  }
}, TICK_MS).unref();

httpServer.listen(PORT, "0.0.0.0", () => {
  console.log(`[NIGHTFALL] multiplayer server listening on :${PORT} at ${TICK_RATE} TPS`);
});
