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

  players.forEach(socket => socket.emit("map:vote", { map: "Research Facility 01" }));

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

  // Server must reject teleportation and out-of-map movement coordinates.
  killer.emit("player:input", {
    position: { x: 1000, y: 1.68, z: 1000 },
    rotation: { yaw: 0, pitch: 0 }, movement: "sprinting", flashlight: false
  });
  await new Promise(resolve => setTimeout(resolve, 80));
  const antiCheatSnapshot = await waitEvent(killer, "state:snapshot");
  const antiCheatPlayer = antiCheatSnapshot.players.find(p => p.id === killer.id);
  assert.deepEqual(antiCheatPlayer.position, killerPosition, "server must reject teleport/out-of-bounds movement");

  const eliminatedEvent = waitEvent(killer, "player:eliminated");
  killer.emit("killer:attack", { targetId: target.id });
  const eliminated = await eliminatedEvent;
  assert.equal(eliminated.playerId, target.id, "Killer melee should eliminate an in-range Survivor");

  await waitEvent(players[0], "state:snapshot");

  // The actual Research Facility objective chain is server-authoritative.
  const facilityIndex = players.findIndex((socket, index) => {
    if (starts[index].yourRole !== "SURVIVOR") return false;
    const self = starts[index].players.find(p => p.id === socket.id);
    return self && self.position.z <= -30;
  });
  assert.notEqual(facilityIndex, -1, "one Survivor must spawn near the third relay");
  const facilityPlayer = players[facilityIndex];
  const facilityStart = starts[facilityIndex].players.find(p => p.id === facilityPlayer.id).position;
  const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
  async function moveTo(from, to) {
    const distance = Math.hypot(to.x-from.x,to.y-from.y,to.z-from.z);
    const steps = Math.max(1, Math.ceil(distance / 1.15));
    for (let step=1; step<=steps; step++) {
      const t=step/steps;
      await delay(205);
      facilityPlayer.emit("player:input", {
        position:{x:from.x+(to.x-from.x)*t,y:from.y+(to.y-from.y)*t,z:from.z+(to.z-from.z)*t},
        rotation:{yaw:0,pitch:0},movement:"sprinting",flashlight:false
      });
    }
    await delay(80);
  }
  const relayPositions=[
    {x:-2.45,y:1.68,z:-9},
    {x:2.45,y:1.68,z:-22},
    {x:-2.45,y:1.68,z:-35}
  ];
  const deniedRelay=await new Promise(resolve=>killer.emit("facility:relay-complete",{relayIndex:0},resolve));
  assert.ok(deniedRelay?.error,"Killer must not be allowed to restore relays");
  let facilityPosition={...facilityStart};
  const relayOrder=[2,1,0];
  for(const relayIndex of relayOrder){
    if(Math.hypot(facilityPosition.x-relayPositions[relayIndex].x,facilityPosition.z-relayPositions[relayIndex].z)>3.5){
      await moveTo(facilityPosition,relayPositions[relayIndex]);
      facilityPosition={...relayPositions[relayIndex]};
    }
    const result=await emitAck(facilityPlayer,"facility:relay-complete",{relayIndex});
    assert.equal(result.success,true,"Relay "+relayIndex+" should complete in interaction range");
  }
  const accessCard={x:8.35,y:1.68,z:-13.1};
  await moveTo(facilityPosition,accessCard);
  facilityPosition=accessCard;
  const exitUnlocked=waitEvent(facilityPlayer,"exit:unlocked");
  const cardResult=await emitAck(facilityPlayer,"facility:keycard-pickup",{});
  assert.equal(cardResult.success,true,"Survivor should collect the access card in range");
  const unlocked=await exitUnlocked;
  assert.equal(unlocked.status,"unlocked","three relays plus access card must unlock the exit");
  const mikhailPosition={x:9.55,y:1.68,z:-43.1};
  await moveTo(facilityPosition,mikhailPosition);
  facilityPosition=mikhailPosition;
  const rescueResult=await emitAck(facilityPlayer,"facility:mikhail-rescue",{});
  assert.equal(rescueResult.success,true,"Survivor should rescue Dr. Mikhail at the capsule");
  const exitPosition={x:0,y:1.68,z:-50.35};
  await moveTo(facilityPosition,exitPosition);
  const sacrificeResult=await emitAck(facilityPlayer,"facility:mikhail-sacrifice",{});
  assert.equal(sacrificeResult.success,true,"Mikhail sacrifice should be confirmed at the exit");
  const escapedEvent=waitEvent(facilityPlayer,"player:escaped");
  const escapeResult=await emitAck(facilityPlayer,"survivor:escape",{});
  assert.equal(escapeResult.success,true,"Survivor should escape after the exit sequence");
  assert.equal((await escapedEvent).playerId,facilityPlayer.id);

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

  console.log("Multiplayer integration checks passed: 8-player auto-start, private roles, snapshots, Killer melee, server-authoritative three-relay/access-card/Mikhail/escape chain, and 2-player Force Start.");
} finally {
  for (const socket of sockets) socket.disconnect();
  server.kill("SIGTERM");
}
