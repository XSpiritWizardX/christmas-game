import { RoomInvite, inviteCode } from "./mobileParty.jsx";
import { actionNames, roundTips } from "./roundTips.js";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { io } from "socket.io-client";
import GameCanvas from "./GameCanvas.jsx";
import Joystick from "./Joystick.jsx";

const SERVER_URL = import.meta.env.VITE_SERVER_URL || "http://localhost:5000";

const defaultName = "";
const PLAYER_COLORS = [
  { id: "red", label: "Red", hex: "#e53935" },
  { id: "orange", label: "Orange", hex: "#fb8c00" },
  { id: "yellow", label: "Yellow", hex: "#fdd835" },
  { id: "lime", label: "Lime", hex: "#c0ca33" },
  { id: "green", label: "Green", hex: "#43a047" },
  { id: "teal", label: "Teal", hex: "#00897b" },
  { id: "cyan", label: "Cyan", hex: "#00acc1" },
  { id: "blue", label: "Blue", hex: "#1e88e5" },
  { id: "indigo", label: "Indigo", hex: "#3949ab" },
  { id: "purple", label: "Purple", hex: "#8e24aa" },
  { id: "magenta", label: "Magenta", hex: "#d81b60" },
  { id: "pink", label: "Pink", hex: "#f06292" },
  { id: "brown", label: "Brown", hex: "#6d4c41" },
  { id: "gray", label: "Gray", hex: "#546e7a" },
  { id: "black", label: "Black", hex: "#263238" },
  { id: "white", label: "White", hex: "#ffffff" }
].map((color) => ({
  ...color,
  sprite: `/assets/pixel/players/player-${color.id}.svg`
}));

const COLOR_LOOKUP = PLAYER_COLORS.reduce((acc, color) => {
  acc[color.id] = color;
  return acc;
}, {});

import { levels, heroes, festivalTrack, playBell } from "./festival";

const SOFT_CHRISTMAS_TRACK = "/assets/audio/soft-christmas-song-no-copyright-music-437579.mp3";
const MUSIC_TRACKS = {
  menu: SOFT_CHRISTMAS_TRACK,
  lobby: SOFT_CHRISTMAS_TRACK,
  workshop: "/assets/audio/The_Christmas_Spirit_is_Here_2025-12-23T171642.wav",
  bonus: "/assets/audio/gamergang-silent-moments-258504.mp3",
  trails: "/assets/audio/i-love-my-8-bit-game-console-301272.mp3",
  snowball: "/assets/audio/chiptune-symphony-8bit-game-theme-music-381366.mp3",
  hunt: "/assets/audio/christmas-snowball-fight-loop-125954.mp3",
  hill: "/assets/audio/gamergang-echoes-of-tomorrow-258508.mp3",
  thin_ice: "/assets/audio/round-ice.wav",
  light: SOFT_CHRISTMAS_TRACK,
  ice: "/assets/audio/retro-chiptune-adventure-8-bit-video-game-music-318059.mp3",
  survival: "/assets/audio/A_Gamers_Christmas_Wish_2025-12-23T170832.wav"
};

const SFX_TRACKS = {
  whoosh: "/assets/audio/whoosh.wav",
  collect: "/assets/audio/collect.wav"
};
function FestivalMenu({room,you,host,emit}) {
  const [mode,rounds,difficulty,ai] = room.settings || ["random",0,"medium","medium"];
  const settings = {mode,rounds,difficulty,ai};
  const select = (label,key,options) => <label>{label} <select aria-label={label} value={settings[key]} onChange={e=>emit("festival_settings",{...settings,[key]:key==="rounds"?Number(e.target.value):e.target.value})}>{options.map(([value,name])=><option key={value} value={value}>{name}</option>)}</select></label>;
  const [quiet,setQuiet]=useState(()=>document.documentElement.dataset.motion==="reduced");
  return <section className="festival-menu">
    <label><input type="checkbox" checked={quiet} onChange={e=>{const value=e.target.checked?"reduced":"auto"; localStorage.setItem("snowMotion",value); document.documentElement.dataset.motion=value; setQuiet(e.target.checked);}}/> Reduce motion</label>
    {host && <div className="festival-settings">
      {select("Level","mode",[["random","Random rotation"],...["snowball","survival","hunt","thin_ice","hill","light","ice","trails","maze","bonus"].map(k=>[k,k.replace("_"," ")]),...Object.entries(levels).map(([k,v])=>[k,v[0]])])}
      {select("Rounds","rounds",Array.from({length:21},(_,i)=>[i,i||"Automatic"]))}
      {["difficulty","ai"].map(k=><React.Fragment key={k}>{select(k==="ai"?"Bot difficulty":"Hazard difficulty",k,["easy","medium","hard"].map(v=>[v,v]))}</React.Fragment>)}
    </div>}
    <h3>Choose your character</h3><div className="festival-roster">
    {Object.entries({classic:"Classic",...heroes}).map(([id,label])=><button type="button" key={id} aria-pressed={(you?.character||"classic")===id} onClick={()=>emit("festival_character",{character:id})}><img alt="" src={id==="classic"?"/assets/pixel/players/player-red.svg":"/assets/festival/"+id+".svg"}/>{label}</button>)}
    </div></section>;
}
document.documentElement.dataset.motion = localStorage.getItem("snowMotion") || "auto";
const DEFAULT_MUSIC_VOLUME = 0.5;
const DEFAULT_SFX_VOLUME = 0.4;

const roundName = (roundType) => {
  if (levels[roundType]) return levels[roundType][0];
  switch (roundType) {
    case "survival":
      return "Round 5 - Survival";
    case "snowball":
      return "Round 4 - Snowball Fight";
    case "hunt":
      return "Round 3 - Monster Hunt";
    case "thin_ice":
      return "Round 1 - Thin Ice";
    case "light":
      return "Round 6 - Carry the Light";
    case "ice":
      return "Round 7 - Ice Slide";
    case "trails":
      return "Glow Trails";
    case "hill":
      return "Round 2 - King of the Hill";
    case "bonus":
      return "Bonus Round - Tap";
    default:
      return "Lobby";
  }
};

const roundLabel = (roundType) => {
  if (levels[roundType]) return levels[roundType][0];
  switch (roundType) {
    case "survival":
      return "Survival";
    case "snowball":
      return "Snowball Fight";
    case "hunt":
      return "Monster Hunt";
    case "thin_ice":
      return "Thin Ice";
    case "light":
      return "Carry the Light";
    case "ice":
      return "Ice Slide";
    case "trails":
      return "Glow Trails";
    case "hill":
      return "King of the Hill";
    case "bonus":
      return "Bonus Tap";
    default:
      return "Lobby";
  }
};

const roundInstruction = (roundType) => {
  if (levels[roundType]) return levels[roundType][1];
  switch (roundType) {
    case "survival":
      return "Dodge falling snowflakes and grab candy for points. Defeat the enemies to even the odds.";
    case "snowball":
      return "Players are separated into two teams. Players have three health. Throw snowballs to eliminate the other team. Watch for big snowballs crossing the map.";
    case "hunt":
      return "Monsters charge from every side. Hit them for points as the waves get tougher.";
    case "thin_ice":
      return "Every step breaks the ice. Keep moving no matter hwat. Dash to jump over broken ice. Points every second";
    case "light":
      return "The christmas light will spawn randomly on the map. Hold the light to score up to twenty seconds; pass it to nearby players. And travel near the light holder for points. If hit, it drops.";
    case "ice":
      return "Stay alive on the slope. Avoid trees and monsters and snowflakes; collect stars and points each second.";
    case "trails":
      return "Fill the map with your color. Avoid other trails to survive.";
    case "hill":
      return "Fight up the hill. Score while standing on the hill.";
    case "bonus":
      return "Tap fast to rack up points.";
    default:
      return "Get ready for the next round.";
  }
};

const formatTime = (seconds) => {
  if (seconds <= 0) return "0";
  return String(seconds);
};

const clamp01 = (value) => Math.min(1, Math.max(0, value));

const normalizeCode = (value) => value.replace(/\s+/g, "").toUpperCase();

const roomToWorld = (room) => {
  if (!room) return null;
  return {
    width: room.width || 960,
    height: room.height || 540,
    players: room.players || [],
    projectiles: [],
    monsterProjectiles: [],
    monsters: [],
    decorations: [],
    hazards: [],
    gifts: [],
    walls: [],
    trails: [],
    light: {},
    hill: {},
    thinIce: {}
  };
};

const mergeWorldWithRoom = (prevWorld, room) => {
  if (!room) return prevWorld;
  const base = prevWorld || roomToWorld(room);
  return {
    ...base,
    width: room.width || base.width,
    height: room.height || base.height,
    players: room.players || base.players || []
  };
};

export default function App() {
  const socketRef = useRef(null);
  const lastInputValueRef = useRef({ x: 0, y: 0 });
  const audioRef = useRef(null);
  const currentTrackRef = useRef("");
  const thinIceIndexRef = useRef(new Set());
  const sfxRef = useRef({
    whoosh: { pool: [], index: 0 },
    collect: { pool: [], index: 0 }
  });
  const prevGiftsRef = useRef([]);
  const [quickStarting, setQuickStarting] = useState(false);
  const [connected, setConnected] = useState(false);
  const [name, setName] = useState(defaultName);
  const [roomCode, setRoomCode] = useState(inviteCode);
  const [hand, setHand] = useState(() => localStorage.getItem("controlHand") || "right");
  const [size, setSize] = useState(() => localStorage.getItem("controlSize") || "standard");
  const [room, setRoom] = useState(null);
  const [world, setWorld] = useState(null);
  const [youId, setYouId] = useState("");
  const [colorId, setColorId] = useState(PLAYER_COLORS[0].id);
  const [error, setError] = useState("");
  const [timeLeft, setTimeLeft] = useState(0);
  const [menuOpen, setMenuOpen] = useState(false);
  const [leaderboardOpen, setLeaderboardOpen] = useState(false);
  const [isMuted, setIsMuted] = useState(() => localStorage.getItem("musicMuted") === "true");
  const [musicVolume, setMusicVolume] = useState(() => {
    const stored = Number(localStorage.getItem("musicVolume") ?? DEFAULT_MUSIC_VOLUME);
    return Number.isFinite(stored) ? clamp01(stored) : DEFAULT_MUSIC_VOLUME;
  });
  const [sfxVolume, setSfxVolume] = useState(() => {
    const stored = Number(localStorage.getItem("sfxVolume") ?? DEFAULT_SFX_VOLUME);
    return Number.isFinite(stored) ? clamp01(stored) : DEFAULT_SFX_VOLUME;
  });
  const mixRef=useRef(0);
  mixRef.current=isMuted?0:sfxVolume;
  const [counting,setCounting]=useState(false);
  const [needsTap, setNeedsTap] = useState(false);
  const [announcement, setAnnouncement] = useState(null);
  const [storeOpen, setStoreOpen] = useState(false);
  const [storeData, setStoreData] = useState(null);
  const [storeError, setStoreError] = useState("");
  const [authOpen, setAuthOpen] = useState(false);
  const [authToken, setAuthToken] = useState(() => localStorage.getItem("authToken") || "");
  const [authError, setAuthError] = useState("");
  const [authForm, setAuthForm] = useState({
    firstName: "",
    lastName: "",
    email: "",
    password: "",
    confirmPassword: ""
  });
  const [authMode, setAuthMode] = useState("login");
  const isHollyName =
    (room?.players?.find((player) => player.id === youId)?.name ?? name)
      .trim()
      .toLowerCase() === "holly";

  useEffect(() => {
    const socket = io(SERVER_URL, { transports: ["websocket", "polling"] });
    socketRef.current = socket;

    socket.on("connect", () => setConnected(true));
    socket.on("disconnect", () => { setConnected(false); setQuickStarting(false); });
    socket.on("server_error", (payload) => {
      setQuickStarting(false);
      setError(payload?.message || "Server error");
    });
    socket.on("room_joined", (payload) => {
      setRoom(payload.room);
      setYouId(payload.youId);
      setWorld((prev) => mergeWorldWithRoom(prev, payload.room));
      setError("");
    });
    socket.on("room_update", (payload) => {
      setRoom(payload.room);
      setWorld((prev) => mergeWorldWithRoom(prev, payload.room));
    });
    socket.on("world_state", (payload) => {
      setWorld((prev) => {
        const nextWorld = payload.world;
        if (!nextWorld) return prev;
        const thinIce = nextWorld.thinIce;
        if (thinIce && thinIce.brokenFull === false) {
          const broken = prev?.thinIce?.broken ? [...prev.thinIce.broken] : [];
          const index = thinIceIndexRef.current;
          if (index.size === 0 && broken.length) {
            broken.forEach((entry) => {
              index.add(`${entry[0]}|${entry[1]}`);
            });
          }
          const updates = thinIce.brokenUpdates || [];
          updates.forEach((entry) => {
            const key = `${entry[0]}|${entry[1]}`;
            if (!index.has(key)) {
              index.add(key);
              broken.push(entry);
            }
          });
          return {
            ...nextWorld,
            thinIce: {
              ...thinIce,
              broken,
              brokenFull: true,
            },
          };
        }
        if (nextWorld.trailsFull === false) {
          const merged = prev?.trails ? [...prev.trails] : [];
          const updates = nextWorld.trailUpdates || [];
          if (updates.length) {
            const index = new Map();
            merged.forEach((trail, idx) => {
              index.set(`${trail.x}|${trail.y}`, idx);
            });
            updates.forEach((trail) => {
              const key = `${trail.x}|${trail.y}`;
              const existing = index.get(key);
              if (existing !== undefined) {
                const lastIndex = merged.length - 1;
                if (existing !== lastIndex) {
                  const lastTrail = merged[lastIndex];
                  merged[existing] = lastTrail;
                  index.set(`${lastTrail.x}|${lastTrail.y}`, existing);
                }
                merged[lastIndex] = trail;
                index.set(key, lastIndex);
              } else {
                index.set(key, merged.length);
                merged.push(trail);
              }
            });
          }
          return { ...nextWorld, trails: merged };
        }
        if (thinIce && thinIce.brokenFull) {
          const nextBroken = thinIce.broken || [];
          const index = thinIceIndexRef.current;
          index.clear();
          nextBroken.forEach((entry) => {
            index.add(`${entry[0]}|${entry[1]}`);
          });
        }
        return nextWorld;
      });
      setRoom((prev) => {
        if (!payload.room) return prev;
        return { ...prev, ...payload.room, players: payload.world.players };
      });
    });
    socket.on("party_countdown",payload=>{setCounting(payload.value!=="GO!");playBell(payload.value==="GO!"?"go":"count",mixRef.current);});
    socket.on("round_started", (payload) => {
      setQuickStarting(false);
      setRoom(payload.room);
    });
    socket.on("round_ended", (payload) => {
      setRoom(payload.room);
    });
    socket.on("game_over", (payload) => {
      setRoom(payload.room);
    });
    socket.on("announcement", (payload) => {
      const message = payload?.message;
      if (!message) return;
      setAnnouncement({ message, duration: payload?.duration || 3 });
    });
    socket.on("store_data", (payload) => {
      setStoreData(payload || null);
      setStoreError("");
    });
    socket.on("store_error", (payload) => {
      setStoreError(payload?.message || "Store error");
    });

    const expired = () => { resetState(); setError("Your room reservation expired. Join another room or create one."); };
    window.addEventListener("snowdash:resume-expired", expired);
    return () => {
      window.removeEventListener("snowdash:resume-expired", expired);
      socket.disconnect();
    };
  }, []);

  useEffect(() => {
    if (!room?.roundEndsAt) {
      setTimeLeft(0);
      return;
    }
    const tick = () => {
      const remaining = Math.max(0, Math.ceil(room.roundEndsAt - Date.now() / 1000));
      setTimeLeft(remaining);
    };
    tick();
    const id = setInterval(tick, 200);
    return () => clearInterval(id);
  }, [room?.roundEndsAt]);

  useEffect(() => {
    if (!authToken) return;
    localStorage.setItem("authToken", authToken);
  }, [authToken]);

  useEffect(() => {
    localStorage.setItem("musicMuted", String(isMuted));
  }, [isMuted]);

  useEffect(() => {
    localStorage.setItem("musicVolume", String(musicVolume));
  }, [musicVolume]);

  useEffect(() => {
    localStorage.setItem("sfxVolume", String(sfxVolume));
  }, [sfxVolume]);

  const trackSrc = useMemo(() => {
    if (!room) return MUSIC_TRACKS.menu;
    if (room.status === "finished") {
      const me=room.players.find(p=>p.id===youId);
      return festivalTrack(me?.winner?"victory":"defeat");
    }
    if (counting) return festivalTrack("countdown");
    if (room.status === "lobby") return MUSIC_TRACKS.lobby;
    const roundType = room.roundType || "lobby";
    if (MUSIC_TRACKS[roundType]) return MUSIC_TRACKS[roundType];
    if (levels[roundType]) return festivalTrack(roundType);
    return MUSIC_TRACKS.workshop;
  }, [room?.roundType, room?.status, counting]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !trackSrc) return;
    const changed = currentTrackRef.current !== trackSrc;
    if (changed) {
      currentTrackRef.current = trackSrc;
      audio.src = trackSrc;
      audio.load();
    }
    audio.loop = true;
    audio.volume = changed ? 0 : musicVolume;
    audio.muted = isMuted;
    const playPromise = audio.play();
    if (playPromise && typeof playPromise.catch === "function") {
      playPromise.catch(() => setNeedsTap(true));
    }
    if (!changed) return;
    const start=performance.now();
    const fade=setInterval(()=>{
      const fraction=Math.min(1,(performance.now()-start)/450);
      audio.volume=musicVolume*fraction;
      if (fraction===1) clearInterval(fade);
    },30);
    return ()=>clearInterval(fade);
  }, [trackSrc, isMuted, musicVolume]);

  useEffect(() => {
    const makePool = (src, size = 4) =>
      Array.from({ length: size }, () => {
        const audio = new Audio(src);
        audio.preload = "auto";
        audio.volume = sfxVolume;
        return audio;
      });
    const whooshPool = makePool(SFX_TRACKS.whoosh, 4);
    const collectPool = makePool(SFX_TRACKS.collect, 3);
    sfxRef.current = {
      whoosh: { pool: whooshPool, index: 0 },
      collect: { pool: collectPool, index: 0 }
    };
    return () => {
      [...whooshPool, ...collectPool].forEach((audio) => {
        audio.pause();
        audio.src = "";
      });
    };
  }, []);

  useEffect(() => {
    Object.values(sfxRef.current).forEach((entry) => {
      if (!entry.pool) return;
      entry.pool.forEach((audio) => {
        audio.muted = false;
        audio.volume = sfxVolume;
      });
    });
  }, [sfxVolume]);

  useEffect(() => {
    if (!needsTap) return;
    const resume = () => {
      const audio = audioRef.current;
      if (!audio) return;
      audio.muted = isMuted;
      audio.play().then(() => setNeedsTap(false)).catch(() => {});
    };
    window.addEventListener("pointerdown", resume);
    return () => window.removeEventListener("pointerdown", resume);
  }, [needsTap, isMuted]);

  const you = useMemo(() => {
    return room?.players?.find((player) => player.id === youId);
  }, [room?.players, youId]);

  useEffect(() => {
    if (you?.color && you.color !== colorId) {
      setColorId(you.color);
    }
  }, [you?.color, colorId]);

  useEffect(() => {
    if (!isHollyName) return;
    if (colorId === "black") return;
    setColorId("black");
    if (room?.status === "lobby") {
      emit("set_color", { color: "black" });
    }
  }, [colorId, isHollyName, room?.status]);

  useEffect(() => {
    if (!you || !room || !isHollyName) return;
    if (you.color === "black") return;
    setColorId("black");
    emit("set_color", { color: "black" });
  }, [you, room, youId, isHollyName]);

  useEffect(() => {
    if (!announcement) return undefined;
    const id = setTimeout(() => setAnnouncement(null), announcement.duration * 1000);
    return () => clearTimeout(id);
  }, [announcement]);

  useEffect(() => {
    if (!storeOpen) return;
    emit("get_store", { token: authToken });
  }, [storeOpen, authToken]);

  const sortedPlayers = useMemo(() => {
    if (!room?.players) return [];
    return [...room.players].sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return b.roundScore - a.roundScore;
    });
  }, [room?.players]);

  const takenColors = useMemo(() => {
    if (!room?.players) return new Set();
    return new Set(
      room.players.filter((player) => player.id !== youId).map((player) => player.color)
    );
  }, [room?.players, youId]);
  const hollyInRoom = useMemo(() => {
    return Boolean(
      room?.players?.some((player) => (player.name || "").trim().toLowerCase() === "holly")
    );
  }, [room?.players]);

  const resetState = () => {
    setQuickStarting(false);
    setRoom(null);
    setWorld(null);
    setYouId("");
    setError("");
    setAnnouncement(null);
    setMenuOpen(false);
    setLeaderboardOpen(false);
    setStoreOpen(false);
    lastInputValueRef.current = { x: 0, y: 0 };
  };

  const emit = (event, payload) => {
    if (!socketRef.current) return;
    socketRef.current.emit(event, payload);
  };

  const handleCreate = () => {
    setError("");
    emit("create_room", { name, color: colorId, token: authToken });
  };

  const handleJoin = () => {
    const code = normalizeCode(roomCode);
    setError("");
    emit("join_room", { name, room: code, color: colorId, token: authToken });
  };

  const handleBuyItem = (itemId) => {
    setStoreError("");
    emit("buy_item", { token: authToken, itemId });
  };

  const handleAuthChange = (field, value) => {
    setAuthForm((prev) => ({ ...prev, [field]: value }));
  };

  const validateEmail = (value) => /\S+@\S+\.\S+/.test(value);

  const handleSignup = async () => {
    setAuthError("");
    if (!authForm.firstName.trim() || !authForm.lastName.trim()) {
      setAuthError("First and last name are required.");
      return;
    }
    if (!validateEmail(authForm.email)) {
      setAuthError("Enter a valid email.");
      return;
    }
    if (authForm.password.length < 6) {
      setAuthError("Password must be at least 6 characters.");
      return;
    }
    if (authForm.password !== authForm.confirmPassword) {
      setAuthError("Passwords do not match.");
      return;
    }
    try {
      const response = await fetch(`${SERVER_URL}/signup`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(authForm)
      });
      const data = await response.json();
      if (!response.ok) {
        setAuthError(data?.error || "Signup failed");
        return;
      }
      setAuthToken(data.token || "");
      setAuthOpen(false);
      setAuthMode("login");
    } catch (err) {
      setAuthError("Signup failed");
    }
  };

  const handleLogin = async () => {
    setAuthError("");
    if (!validateEmail(authForm.email)) {
      setAuthError("Enter a valid email.");
      return;
    }
    if (authForm.password.length < 6) {
      setAuthError("Password must be at least 6 characters.");
      return;
    }
    try {
      const response = await fetch(`${SERVER_URL}/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: authForm.email,
          password: authForm.password
        })
      });
      const data = await response.json();
      if (!response.ok) {
        setAuthError(data?.error || "Login failed");
        return;
      }
      setAuthToken(data.token || "");
      setAuthOpen(false);
      setAuthMode("login");
    } catch (err) {
      setAuthError("Login failed");
    }
  };

  const handleLogout = async () => {
    try {
      await fetch(`${SERVER_URL}/logout`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${authToken}`
        }
      });
    } catch (err) {
      // Ignore logout errors; still clear local auth.
    }
    localStorage.removeItem("authToken");
    setAuthToken("");
    setAuthOpen(false);
  };

  const handleReadyToggle = () => {
    emit("set_ready", { ready: !you?.ready });
  };

  const handleStart = () => {
    setMenuOpen(false);
    emit("start_game");
  };

  const toggleMute = () => {
    setIsMuted((prev) => !prev);
  };

  const handleMusicVolumeChange = (event) => {
    const next = clamp01(Number(event.target.value) / 100);
    setMusicVolume(next);
    if (next > 0 && isMuted) {
      setIsMuted(false);
    }
  };

  const handleSfxVolumeChange = (event) => {
    const next = clamp01(Number(event.target.value) / 100);
    setSfxVolume(next);
  };

  const playSfx = (name) => {
    const entry = sfxRef.current[name];
    if (!entry || !entry.pool || entry.pool.length === 0) return;
    if (isMuted || sfxVolume <= 0) return;
    const index = entry.index % entry.pool.length;
    entry.index += 1;
    const audio = entry.pool[index];
    audio.currentTime = 0;
    audio.muted = false;
    audio.volume = sfxVolume;
    audio.play().catch(() => {});
  };
  const playWhoosh = () => playSfx("whoosh");
  const playCollect = () => playSfx("collect");

  const priorVitals=useRef(null);
  useEffect(()=>{
    const prior=priorVitals.current;
    if (levels[room?.roundType] && room?.status==="in_round" && prior?.round===room.currentRound) {
      if (you?.ringsLeft<prior.hearts) playBell("hurt",mixRef.current);
      else if (you?.roundScore>prior.score || you?.cargo>prior.cargo) playCollect();
    }
    priorVitals.current={round:room?.currentRound,hearts:you?.ringsLeft,score:you?.roundScore,cargo:you?.cargo};
  },[room?.currentRound,room?.status,you?.ringsLeft,you?.roundScore,you?.cargo]);
  const handleAddAi = () => {
    emit("add_ai");
  };

  const handleRemoveAi = () => {
    emit("remove_ai");
  };

  useEffect(() => {
    const remind = () => {
      if (!document.hidden && connected && room?.status === "in_round") {
        setAnnouncement({ message: roundTips[room.roundType], duration: 3 });
      }
    };
    document.addEventListener("visibilitychange", remind);
    return () => document.removeEventListener("visibilitychange", remind);
  }, [connected, room?.status, room?.roundType]);

  const handleStartRound = () => {
    emit("start_round");
  };

  const handleAction = () => {
    emit("action");
    if (!room) return;
    if (room.status === "finished") return;
    if(levels[room.roundType]) playBell("strike",mixRef.current,Math.max(0,Object.keys(heroes).indexOf(you?.character)));
    const roundType = room.roundType;
    const isThrowRound =
      room.status === "lobby" ||
      room.status === "between_rounds" ||
      roundType === "snowball" ||
      roundType === "maze" ||
      roundType === "light" ||
      roundType === "survival" ||
      roundType === "ice" ||
      roundType === "hunt" ||
      roundType === "hill";
    if ((isThrowRound || levels[roundType]) && !(roundType === "light" && you?.hasLight)) {
      playWhoosh();
    }
  };

  const handleLeave = () => {
    emit("leave_room");
    resetState();
  };

  const handleColorPick = (color) => {
    setError("");
    if (isHollyName && color !== "black") {
      return;
    }
    setColorId(color);
    if (room?.status === "lobby") {
      emit("set_color", { color });
    }
  };

  const handleJoystick = (x, y) => {
    const last = lastInputValueRef.current;
    if (last.x !== x || last.y !== y) {
      lastInputValueRef.current = {x,y};
      emit("player_input",{x,y});
    }
  };

  const isHost = room?.hostId === youId;
  const nextRound = room ? Math.min(room.currentRound + 1, room.maxRounds) : 1;
  const nextRoundType = room?.nextRoundType || room?.roundType;
  const waitingForHost = room?.status === "between_rounds";
  const inLobby = room?.status === "lobby";
  const topThree = sortedPlayers.slice(0, 3);
  const youPlacement = sortedPlayers.findIndex((player) => player.id === youId) + 1;

  const actionLabel = (() => {
    if (!room) return "Action";
    if (room.status === "in_round" && room.roundType === "raceway") return "Boost ×" + (you?.boostCharges ?? 1);
    if (room.status === "in_round" && room.roundType === "workshop" && you?.cargo === 2) return "Stacked";
    if (room.status === "in_round" && actionNames[room.roundType]) return actionNames[room.roundType];
    if (room.roundType === "light" && you?.hasLight) return "Pass";
    if (room.status === "lobby") return "Throw";
    if (room.roundType === "snowball" || room.roundType === "light")
      return "Throw";
    if (room.roundType === "ice" || room.roundType === "survival")
      return "Throw";
    if (room.roundType === "hunt" || room.roundType === "hill")
      return "Throw";
    if (room.roundType === "thin_ice")
      return "Dash";
    if (room.roundType === "trails") return "Splash";
    if (room.roundType === "bonus") return "Tap!";
    return "Action";
  })();

  const dashReadyAt = you?.dashReadyAt ?? 0;
  const dashReady = Date.now() / 1000 >= dashReadyAt;
  const loadBay = world?.festival?.markers?.[0];
  const canStack = loadBay && you?.cargo === 1 && Math.hypot(you.x - loadBay.x, you.y - loadBay.y) < loadBay.r;
  const actionDisabled = (["trails", "thin_ice"].includes(room?.roundType) && !dashReady)
    || (room?.status === "in_round" && room.roundType === "raceway" && you?.boostCharges === 0)
    || (room?.status === "in_round" && room.roundType === "workshop" && !canStack);
  const musicPercent = Math.round(musicVolume * 100);
  const sfxPercent = Math.round(sfxVolume * 100);
  const volumeControls = (
    <div className="volume-controls">
      <label>Action button side <select value={hand} onChange={e => { setHand(e.target.value); localStorage.setItem("controlHand", e.target.value); }}>
        <option value="right">Right</option><option value="left">Left</option>
      </select></label>
      <label>Control size <select value={size} onChange={e => { setSize(e.target.value); localStorage.setItem("controlSize", e.target.value); }}>
        <option value="standard">Standard</option><option value="large">Large</option>
      </select></label>
      <div className="slider-row">
        <label className="slider-label" htmlFor="music-volume">
          Music
        </label>
        <input
          id="music-volume"
          type="range"
          min="0"
          max="100"
          step="1"
          value={musicPercent}
          onChange={handleMusicVolumeChange}
        />
        <span className="slider-value">{musicPercent}%</span>
      </div>
      <div className="slider-row">
        <label className="slider-label" htmlFor="sfx-volume">
          SFX
        </label>
        <input
          id="sfx-volume"
          type="range"
          min="0"
          max="100"
          step="1"
          value={sfxPercent}
          onChange={handleSfxVolumeChange}
        />
        <span className="slider-value">{sfxPercent}%</span>
      </div>
    </div>
  );

  useEffect(() => {
    const gifts = world?.gifts || [];
    const prevGifts = prevGiftsRef.current || [];
    prevGiftsRef.current = gifts;
    if (!room || room.status !== "in_round") return;
    if (!youId) return;
    if (!prevGifts.length || gifts.length >= prevGifts.length) return;
    const youPlayer = world?.players?.find((player) => player.id === youId);
    if (!youPlayer) return;
    const giftMap = new Map(gifts.map((gift) => [gift.id, gift]));
    const removed = prevGifts.filter((gift) => !giftMap.has(gift.id));
    const nearCollected = removed.some((gift) => {
      const dx = (gift.x ?? 0) - (youPlayer.x ?? 0);
      const dy = (gift.y ?? 0) - (youPlayer.y ?? 0);
      return dx * dx + dy * dy < 1600;
    });
    if (nearCollected) {
      playCollect();
    }
  }, [world?.gifts, world?.players, room?.status, youId]);

  return (
    <div className="app">
      <audio ref={audioRef} preload="auto" playsInline />
      {!room && (
        <main className="card fade-in lobby-card">
          <div className="lobby-grid">
            <div className="lobby-left">
              <h1>Christmas Sprint</h1>
              <p className="subtitle">A Christmas Competition.</p>

              {!inviteCode() && <button className="primary quick-play" disabled={!connected || quickStarting}
                onClick={() => {
                  setError("");
                  setQuickStarting(true);
                  emit("quick_play", { name, color: colorId, token: authToken });
                }}>
                {quickStarting ? "Starting race…" : "Quick Play"}
                <small>Race two AI reindeer</small>
              </button>}
              <label className="field">
                <span>Your name</span>
                <input
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  autoFocus={Boolean(inviteCode())}
                  placeholder="Santa"
                  maxLength={16}
                />
              </label>

              <label className="field">
                <span>Room code</span>
                <input
                  value={roomCode}
                  onChange={(event) => setRoomCode(event.target.value)}
                  placeholder="ABCD"
                  maxLength={6}
                />
              </label>

              <div className="button-row">
                <button className="primary" disabled={!connected} onClick={handleCreate}>
                  {connected?"Create room":"Connecting…"}
                </button>
                <button className="secondary" onClick={handleJoin}>
                  Join room
                </button>
              </div>
              <div className="button-row">
                <button className="ghost" onClick={() => setAuthOpen(true)}>
                  {authToken ? "Account" : "Login / Signup"}
                </button>
                <button className="ghost" onClick={() => setStoreOpen(true)}>
                  Store
                </button>
              </div>

              {error && <div className="error">{error}</div>}
            </div>

            <div className="lobby-right">
              <div className="color-section">
                <div className="section-title">Choose your color</div>
                <div className="color-grid">
                  {PLAYER_COLORS.map((color) => {
                    const selected = color.id === colorId;
                    const disabledForHolly = isHollyName && color.id !== "black";
                    const reservedForHolly = hollyInRoom && !isHollyName && color.id === "black";
                    return (
                      <button
                        key={color.id}
                        type="button"
                        className={selected ? "color-option selected" : "color-option"}
                        onClick={() => handleColorPick(color.id)}
                        disabled={disabledForHolly || reservedForHolly}
                        aria-pressed={selected}
                      >
                        <img src={color.sprite} alt="" className="player-avatar" />
                        <span>{color.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </main>
      )}

      {room && (
        <div className="game-shell" data-hand={hand} data-control-size={size}>
          <GameCanvas world={world} room={room} youId={youId} roundType={room.roundType} />

          <div className="hud top-left">
            <div className="hud-title">{roundName(room?.roundType)}</div>
            <div className="hud-sub">
              Room {room.code} · {connected ? "Live" : "Offline"}
            </div>
          </div>

          <div className="hud top-center">
            <div className="round-chip">
              Round {room.currentRound} / {room.maxRounds}
            </div>
            {room.roundEndsAt > 0 && <div className="timer-chip">{formatTime(timeLeft)}s</div>}
            {announcement && (
              <div className="announcement-banner">{announcement.message}</div>
            )}
          </div>

          <div className="hud top-right">
            <div className="hud-header">
              <button className="menu-button" onClick={() => setLeaderboardOpen(true)}>
                Leaderboard
              </button>
              <button className="menu-button" onClick={() => setMenuOpen(true)}>
                Menu
              </button>
            </div>
          </div>

          {inLobby && (
            <>
              {menuOpen && (
                <div className="menu-overlay" onClick={() => setMenuOpen(false)}>
                <div className="menu-card" onClick={(event) => event.stopPropagation()}>
                    <div className="menu-header">
                      <div className="menu-title">Lobby Menu</div>
                      <button
                        className="menu-close"
                        type="button"
                        onClick={() => setMenuOpen(false)}
                        aria-label="Close menu"
                      >
                        ×
                      </button>
                    </div>
                    <div className="menu-actions">
                      <button className="secondary" onClick={handleReadyToggle}>
                        {you?.ready ? "Unready" : "Ready up"}
                      </button>
                      <button className="secondary" onClick={toggleMute} aria-pressed={isMuted}>
                        {isMuted ? "Unmute music" : "Mute music"}
                      </button>
                      {isHost && (
                        <>
                          <button className="primary" onClick={handleStart}>
                            Start game
                          </button>
                          <button className="secondary" onClick={handleAddAi}>
                            Add AI
                          </button>
                          <button className="ghost" onClick={handleRemoveAi}>
                            Remove AI
                          </button>
                        </>
                      )}
                      <button className="ghost" onClick={handleLeave}>
                        Leave
                      </button>
                    </div>
                    <FestivalMenu room={room} you={you} host={isHost} emit={emit} />
                    <RoomInvite code={room.code} />
                    {volumeControls}

                    <div className="color-section compact">
                      <div className="section-title">Pick your color</div>
                      <div className="color-grid">
                        {PLAYER_COLORS.map((color) => {
                          const selected = you?.color === color.id || color.id === colorId;
                          const takenByOther = takenColors.has(color.id);
                          const disabledForHolly = isHollyName && color.id !== "black";
                          const reservedForHolly = hollyInRoom && !isHollyName && color.id === "black";
                          const allowHollyOverride = isHollyName && color.id === "black";
                          const disabled =
                            ((takenByOther && !selected) || disabledForHolly || reservedForHolly) &&
                            !allowHollyOverride;
                          return (
                            <button
                              key={color.id}
                              type="button"
                              className={selected ? "color-option selected" : "color-option"}
                              onClick={() => handleColorPick(color.id)}
                              disabled={disabled}
                              aria-pressed={selected}
                            >
                              <img src={color.sprite} alt="" className="player-avatar" />
                              <span>{color.label}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                    {error && <div className="error">{error}</div>}
                  </div>
                </div>
              )}
            </>
          )}

          {waitingForHost && !quickStarting && (
            <div className="overlay">
              <div className="overlay-card">
                {room.lastResult && <strong>{room.lastResult}</strong>}
                <div className="overlay-title">Next Round: {roundLabel(nextRoundType)}</div>
                <div className="overlay-sub">{roundInstruction(nextRoundType)}</div>
                <div className="overlay-sub">Waiting for host · Start round {nextRound} when ready.</div>
                {room.ballot?.length > 0 && <div className="round-ballot" aria-label="Vote on the next round">
                  {room.ballot.map(({mode, votes}) => <button key={mode} disabled={counting} onClick={() => emit("vote_round", {mode, round: room.currentRound})}>
                    {mode === room.roundType ? "Rematch" : roundLabel(mode)} ({votes})
                  </button>)}
                </div>}
                {isHost && room.currentRound < room.maxRounds && (
                  <button className="primary" onClick={handleStartRound}>
                    Start round {nextRound}
                  </button>
                )}
              </div>
            </div>
          )}

          {room.status === "finished" && (
            <div className="overlay">
              <div className="final-card">
                <div className="final-header">
                  <div>
                    <div className="final-title">Final Results</div>
                    {room.lastResult && <strong>{room.lastResult}</strong>}
                    <div className="final-sub">
                      {youPlacement ? `You placed #${youPlacement}` : "Thanks for playing!"}
                    </div>
                  </div>
                  <img
                    src="/assets/pixel/trophy.svg"
                    alt=""
                    className="trophy-icon"
                  />
                </div>

                <div className="podium">
                  {topThree.map((player, index) => (
                    <div key={player.id} className={`podium-spot place-${index + 1}`}>
                      <div className="podium-rank">#{index + 1}</div>
                      <img
                        src={COLOR_LOOKUP[player.color]?.sprite}
                        alt=""
                        className="player-avatar podium-avatar"
                      />
                      <div className="podium-name">{player.name}</div>
                      <div className="podium-score">{player.score} pts</div>
                    </div>
                  ))}
                </div>

                <div className="final-list">
                  {sortedPlayers.map((player, index) => (
                    <div key={player.id} className="final-row">
                      <span className="final-rank">#{index + 1}</span>
                      <span className="player-name">
                        <img
                          src={COLOR_LOOKUP[player.color]?.sprite}
                          alt=""
                          className="player-avatar"
                        />
                        {player.name}
                      </span>
                      <span className="final-score">{player.score} pts</span>
                    </div>
                  ))}
                </div>

                <div className="final-actions">
                  {isHost && <button onClick={() => emit("start_game")}>Rematch</button>}
                  <button className="primary" onClick={handleLeave}>
                    Back to home
                  </button>
                </div>
              </div>
            </div>
          )}

          {menuOpen && !inLobby && (
            <div className="menu-overlay" onClick={() => setMenuOpen(false)}>
              <div className="menu-card" onClick={(event) => event.stopPropagation()}>
                <div className="menu-header">
                  <div className="menu-title">Menu</div>
                  <button
                    className="menu-close"
                    type="button"
                    onClick={() => setMenuOpen(false)}
                    aria-label="Close menu"
                  >
                    ×
                  </button>
                </div>
                <div className="menu-actions">
                  <button className="secondary" onClick={toggleMute} aria-pressed={isMuted}>
                    {isMuted ? "Unmute music" : "Mute music"}
                  </button>
                  <button className="ghost" onClick={handleLeave}>
                    Leave game
                  </button>
                </div>
                {volumeControls}
              </div>
            </div>
          )}

          {leaderboardOpen && (
            <div className="menu-overlay" onClick={() => setLeaderboardOpen(false)}>
              <div className="menu-card" onClick={(event) => event.stopPropagation()}>
                <div className="menu-header">
                  <div className="menu-title">Leaderboard</div>
                  <button
                    className="menu-close"
                    type="button"
                    onClick={() => setLeaderboardOpen(false)}
                    aria-label="Close leaderboard"
                  >
                    ×
                  </button>
                </div>
                <div className="score-list">
                  {sortedPlayers.map((player) => (
                    <div key={player.id} className="score-row">
                      <span className="player-name">
                        <img
                          src={COLOR_LOOKUP[player.color]?.sprite}
                          alt=""
                          className="player-avatar"
                        />
                        {player.name}
                      </span>
                      {inLobby ? (
                        <span className={player.ready ? "ready-pill ready" : "ready-pill"}>
                          {player.ready ? "Ready" : "Not ready"}
                        </span>
                      ) : (
                        <span className="score-value">{player.score}</span>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {error && !inLobby && <div className="toast error">{error}</div>}

          <div className="hud bottom-left">
            <Joystick onMove={handleJoystick} onAction={handleAction} />
          </div>

          <div className="hud bottom-right">
            <button
              className="action-button"
              onPointerDown={handleAction}
              disabled={actionDisabled}
            >
              {actionLabel}
            </button>
          </div>
        </div>
      )}

      {storeOpen && !room && (
        <div className="menu-overlay" onClick={() => setStoreOpen(false)}>
          <div className="menu-card" onClick={(event) => event.stopPropagation()}>
            <div className="menu-header">
              <div className="menu-title">Store</div>
              <button
                className="menu-close"
                type="button"
                onClick={() => setStoreOpen(false)}
                aria-label="Close store"
              >
                ×
              </button>
            </div>
            <div className="score-title">
              Crowns: {storeData?.crowns ?? 0}
            </div>
            <div className="score-list">
              {(storeData?.items || []).map((item) => {
                const owned = storeData?.owned?.includes(item.id);
                return (
                  <div key={item.id} className="score-row">
                    <span>{item.label}</span>
                    <span>
                      {owned ? "Owned" : `${item.cost} crowns`}
                    </span>
                    {!owned && (
                      <button
                        className="secondary"
                        onClick={() => handleBuyItem(item.id)}
                      >
                        Buy
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
            {storeError && <div className="error">{storeError}</div>}
          </div>
        </div>
      )}

      {authOpen && !room && (
        <div className="menu-overlay" onClick={() => setAuthOpen(false)}>
          <div className="menu-card" onClick={(event) => event.stopPropagation()}>
            <div className="menu-header">
              <div className="menu-title">Account</div>
              <button
                className="menu-close"
                type="button"
                onClick={() => setAuthOpen(false)}
                aria-label="Close account"
              >
                ×
              </button>
            </div>
            {authMode === "signup" && (
              <>
                <label className="field">
                  <span>First name</span>
                  <input
                    value={authForm.firstName}
                    onChange={(event) => handleAuthChange("firstName", event.target.value)}
                    placeholder="First"
                  />
                </label>
                <label className="field">
                  <span>Last name</span>
                  <input
                    value={authForm.lastName}
                    onChange={(event) => handleAuthChange("lastName", event.target.value)}
                    placeholder="Last"
                  />
                </label>
              </>
            )}
            <label className="field">
              <span>Email</span>
              <input
                value={authForm.email}
                onChange={(event) => handleAuthChange("email", event.target.value)}
                placeholder="you@email.com"
              />
            </label>
            <label className="field">
              <span>Password</span>
              <input
                type="password"
                value={authForm.password}
                onChange={(event) => handleAuthChange("password", event.target.value)}
                placeholder="6+ characters"
              />
            </label>
            {authMode === "signup" && (
              <label className="field">
                <span>Confirm password</span>
                <input
                  type="password"
                  value={authForm.confirmPassword}
                  onChange={(event) =>
                    handleAuthChange("confirmPassword", event.target.value)
                  }
                  placeholder="Re-enter password"
                />
              </label>
            )}
            <div className="button-row">
              <button
                className="primary"
                onClick={authMode === "signup" ? handleSignup : handleLogin}
              >
                {authMode === "signup" ? "Sign up" : "Log in"}
              </button>
              {authToken ? (
                <button className="secondary" onClick={handleLogout}>
                  Log out
                </button>
              ) : (
                <button
                  className="secondary"
                  onClick={() =>
                    setAuthMode((prev) => (prev === "signup" ? "login" : "signup"))
                  }
                >
                  {authMode === "signup"
                    ? "Have an account? Log in"
                    : "Need an account? Sign up"}
                </button>
              )}
            </div>
            {authError && <div className="error">{authError}</div>}
          </div>
        </div>
      )}
    </div>
  );
}
