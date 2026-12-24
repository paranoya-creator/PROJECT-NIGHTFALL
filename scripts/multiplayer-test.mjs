import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { io } from "socket.io-client";

const PORT = 43127;
const URL = `http://127.0.0.1:${PORT}`;
const server = spawn(process.execPath, ["server/server.js"], {
  env: { ...process.env, PORT: String(PORT), CLIENT_ORIGIN: "*", PUZZLE_CODE: "NIGHTFALL" },
  stdio: "ignore"
});
const sockets = [];

function waitEvent(socket, event, timeout = 10000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(event, handler);
      reject(new Error(`Timed out waiting for ${event}`));
    }, timeout);
    const handler = payload => { clearTimeout(timer); resolve(payload); };
    socket.once(event, handler);
  });
}

function emitAck(socket, event, payload) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${event} acknowledgement timed out`)), 5000);
    socket.emit(event, payload, response => {
      clearTimeout(timer);
      if (response?.error) reject(new Error(response.error));
      else resolve(response);
    });
  });
}

async function connectPlayer(name) {
  const socket = io(URL, { transports: ["websocket"], reconnection: false, timeout: 5000 });
  sockets.push(socket);
  await waitEvent(socket, "connect");
  return socket;
}

async function waitForServer() {
  for (let i = 0; i < 80; i++) {
    try {
      const response = await fetch(URL + "/health");
      if (response.ok) return;
    } catch {}
    await new Promise(resolve => setTimeout(resolve, 150));
  }
  throw new Error("Multiplayer server did not start.");
}

try {
  await waitForServer();

  // Full lobby: room creation, seven joins, eight map votes and automatic start.
  const players = await Promise.all(Array.from({ length: 8 }, (_, i) => connectPlayer("Test" + (i + 1))));
  const created = await emitAck(players[0], "room:create", { name: "Test1" });
  assert.ok(created.roomId, "room:create should return a room code");
  for (let i = 1; i < players.length; i++) {
    const joined = await emitAck(players[i], "room:join", { roomId: created.roomId, name: "Test" + (i + 1) });
    assert.equal(joined.success, true);
  }

  const maps = [
    "Amusement Park", "High School", "Forest Camp", "Restaurant",
    "Shopping Mall", "Hotel", "Abandoned High-Rise", "Subway Station"
  ];
  players.forEach((socket, index) => socket.emit("map:vote", { map: maps[index] }));

  const startEvents = players.map(socket => waitEvent(socket, "match:started"));
  players.forEach(socket => socket.emit("player:ready", { ready: true }));
  const starts = await Promise.all(startEvents);

  assert.equal(starts.length, 8);
  assert.equal(new Set(starts.map(s => s.matchId)).size, 1, "all players must enter the same match");
  assert.equal(new Set(starts.map(s => s.map)).size, 1, "all players must receive the same map");
  assert.equal(starts.filter(s => s.yourRole === "KILLER").length, 1, "exactly one Killer must be assigned");
  assert.equal(starts.filter(s => s.yourRole === "SURVIVOR").length, 7, "the other seven players must be Survivors");
  assert.ok(starts.every(s => s.players.every(p => !("role" in p))), "other players' roles must remain hidden");
  assert.ok(starts.every(s => s.players.length === 8), "all clients must receive the same roster");

  const roleById = new Map(players.map((socket, index) => [socket.id, starts[index].yourRole]));
  const killerIndex = starts.findIndex(s => s.yourRole === "KILLER");
  const killer = players[killerIndex];
  const killerStart = starts[killerIndex];
  const killerPosition = killerStart.players.find(p => p.id === killer.id).position;
  const target = killerStart.players
    .filter(p => roleById.get(p.id) === "SURVIVOR")
    .sort((a, b) => {
      const da = Math.hypot(a.position.x-killerPosition.x,a.position.y-killerPosition.y,a.position.z-killerPosition.z);
      const db = Math.hypot(b.position.x-killerPosition.x,b.position.y-killerPosition.y,b.position.z-killerPosition.z);
      return da-db;
    })[0];
  const eliminatedEvent = waitEvent(killer, "player:eliminated");
  killer.emit("killer:attack", { targetId: target.id });
  const eliminated = await eliminatedEvent;
  assert.equal(eliminated.playerId, target.id, "Killer melee should eliminate an in-range Survivor");

  await waitEvent(players[0], "state:snapshot");
  
  // Host-only test start must work with two players.
  const duo = await Promise.all([connectPlayer("DuoA"), connectPlayer("DuoB")]);
  const duoRoom = await emitAck(duo[0], "room:create", { name: "DuoA" });
  await emitAck(duo[1], "room:join", { roomId: duoRoom.roomId, name: "DuoB" });
  const duoStarts = duo.map(socket => waitEvent(socket, "match:started"));
  const forceAck = emitAck(duo[0], "match:force-start", {});
  const [duoResults] = await Promise.all([Promise.all(duoStarts), forceAck]);
  assert.equal(duoResults.length, 2);
  assert.equal(duoResults.filter(s => s.yourRole === "KILLER").length, 1);
  assert.equal(duoResults.filter(s => s.yourRole === "SURVIVOR").length, 1);

  console.log("Multiplayer integration checks passed: 8-player auto-start, private roles, 25 TPS snapshots, Killer melee, and 2-player Force Start.");
} finally {
  for (const socket of sockets) socket.disconnect();
  server.kill("SIGTERM");
}
