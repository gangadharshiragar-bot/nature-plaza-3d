// Namma Grama 1000m v12 — Complete Engine (15 Screens, Auto-Bots, PUBG Squad, Flute+Birds, Weather, Plane)
(function() {
  var remotePlayers = {}, activeCalls = {}, screens = [], aiBots = [], vehicles = [], hiddenBoxes = [], colliders = [], teashopSpots = [];
  var playMode = "single", familyRoomCode = "FAMILY101", mqttClient = null, myPeer = null, outgoingAudioStream = null, isMicMuted = false;
  var TOPIC_PREFIX = "", PLAYER_TOPIC = "", EVENT_TOPIC = "", activeVehicle = null, mySeatIndex = -1, camYaw = 0, camPitch = 0;

  // Easy Video IDs Configuration (Replace any 11-character YouTube Video ID below)
  var VIDEO_CHANNELS = {
    movies: [
      { title: "Big Buck Bunny 4K Cinema", id: "aqz-KE-bpKQ" },
      { title: "Sintel Fantasy Movie", id: "eRsGyueVLvQ" },
      { title: "Tears of Steel Sci-Fi", id: "R6MlUcmOul8" },
      { title: "Spring Forest Cinema", id: "WhWc3b3KhnY" }
    ],
    news: [
      { title: "Live World & News Feed 1", id: "EngW7tLk6R8" },
      { title: "4K Earth Live Broadcast 2", id: "LXb3EKWsInQ" },
      { title: "Documentary Bulletin 3", id: "eRsGyueVLvQ" }
    ],
    reels: [
      { title: "Wildlife & Nature Short 1", id: "LXb3EKWsInQ" },
      { title: "Village Adventure Reel 2", id: "WhWc3b3KhnY" },
      { title: "Forest Fun Short 3", id: "aqz-KE-bpKQ" }
    ]
  };

  var MAX_MATCH_PLAYERS = 1000, MIN_POPULATED_PLAYERS = 10;
  var webglHost = document.getElementById("webgl-layer"), css3dHost = document.getElementById("css3d-layer"), zoneStatusEl = document.getElementById("zone-status");

  var memStorage = {};
  function safeGet(k, fb) { try { var v = window.localStorage.getItem(k); return v !== null ? v : fb; } catch (e) { return memStorage[k] !== undefined ? memStorage[k] : fb; } }
  function safeSet(k, val) { memStorage[k] = val; try { window.localStorage.setItem(k, val); } catch (e) {} }

  var sharedFam = new URLSearchParams(window.location.search).get("family");
  if (sharedFam && document.getElementById("family-code-input")) document.getElementById("family-code-input").value = sharedFam.toUpperCase();

  var toastEl = document.getElementById("toast-banner"), toastTimer = null;
  function showToast(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg; toastEl.classList.add("show");
    clearTimeout(toastTimer); toastTimer = setTimeout(function() { toastEl.classList.remove("show"); }, 3000);
  }

  function sendYTCommand(iframeEl, funcName, argsArr) {
    if (!iframeEl || !iframeEl.contentWindow) return;
    try { iframeEl.contentWindow.postMessage(JSON.stringify({ event: "command", func: funcName, args: argsArr || [] }), "*"); } catch (e) {}
  }

  // 1. Heart-Touching Flute + Birds Music
  var ambientAudio = { ctx: null, masterGain: null, enabled: true, started: false };
  function playFluteNote(freq, dur) {
    if (!ambientAudio.ctx || !ambientAudio.enabled) return;
    var ctx = ambientAudio.ctx, now = ctx.currentTime;
    var o1 = ctx.createOscillator(), o2 = ctx.createOscillator(), vib = ctx.createOscillator(), vg = ctx.createGain(), ng = ctx.createGain(), flt = ctx.createBiquadFilter(), sg = ctx.createGain();
    o1.type = "sine"; o1.frequency.setValueAtTime(freq, now);
    o2.type = "triangle"; o2.frequency.setValueAtTime(freq * 2, now);
    vib.type = "sine"; vib.frequency.setValueAtTime(4.8, now); vg.gain.setValueAtTime(2.5, now);
    vib.connect(vg); vg.connect(o1.frequency);
    flt.type = "lowpass"; flt.frequency.setValueAtTime(1100, now);
    sg.gain.setValueAtTime(0.08, now); o2.connect(sg);
    ng.gain.setValueAtTime(0.0001, now); ng.gain.linearRampToValueAtTime(0.14, now + 0.45);
    ng.gain.setValueAtTime(0.12, now + dur - 0.55); ng.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    o1.connect(flt); sg.connect(flt); flt.connect(ng); ng.connect(ambientAudio.masterGain);
    o1.start(now); o2.start(now); vib.start(now);
    o1.stop(now + dur + 0.05); o2.stop(now + dur + 0.05); vib.stop(now + dur + 0.05);
  }

  function playBirdChirp() {
    if (!ambientAudio.ctx || !ambientAudio.enabled) return;
    var ctx = ambientAudio.ctx, now = ctx.currentTime;
    for (var c = 0; c < 2; c++) {
      var st = now + c * 0.16, osc = ctx.createOscillator(), g = ctx.createGain(), bf = 2400 + Math.random() * 1400;
      osc.type = "sine"; osc.frequency.setValueAtTime(bf, st);
      osc.frequency.exponentialRampToValueAtTime(bf * 1.38, st + 0.06); osc.frequency.exponentialRampToValueAtTime(bf * 0.92, st + 0.13);
      g.gain.setValueAtTime(0.0001, st); g.gain.linearRampToValueAtTime(0.045, st + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, st + 0.14);
      osc.connect(g); g.connect(ambientAudio.masterGain); osc.start(st); osc.stop(st + 0.15);
    }
  }

  window.startHeartTouchingMusic = function() {
    try {
      if (ambientAudio.started) { if (ambientAudio.ctx && ambientAudio.ctx.state === "suspended") ambientAudio.ctx.resume(); return; }
      var AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      ambientAudio.ctx = new AC(); ambientAudio.masterGain = ambientAudio.ctx.createGain();
      ambientAudio.masterGain.gain.value = 0.75; ambientAudio.masterGain.connect(ambientAudio.ctx.destination);
      ambientAudio.started = true;
      var notes = [261.63, 293.66, 329.63, 392.00, 440.00, 523.25, 587.33], step = 0;
      (function loopFlute() {
        if (ambientAudio.enabled) { playFluteNote(notes[step % notes.length], 2.7); step += (Math.random() > 0.35 ? 1 : 2); }
        setTimeout(loopFlute, 2600);
      })();
      (function loopBirds() {
        if (ambientAudio.enabled) playBirdChirp();
        setTimeout(loopBirds, 3400 + Math.random() * 3200);
      })();
    } catch (e) {}
  };

  var toggleMusicBtn = document.getElementById("toggle-music-btn");
  if (toggleMusicBtn) toggleMusicBtn.addEventListener("click", function() {
    ambientAudio.enabled = !ambientAudio.enabled;
    toggleMusicBtn.textContent = ambientAudio.enabled ? "Music: ON" : "Music: OFF";
    if (ambientAudio.enabled) window.startHeartTouchingMusic();
  });

  // 2. Instagram Social Feed & Follow/Followers
  var myId = safeGet("np_uid", "");
  if (!myId) { myId = "u_" + Math.random().toString(36).substr(2, 8); safeSet("np_uid", myId); }

  var defaultPosts = [
    { id: "p1", author: "Ravi Kumar", text: "Watching movies at Grand Village Theater with 100m surround sound!", likes: 14, liked: false, time: "10m ago" },
    { id: "p2", author: "Ananya S", text: "Listening to flute & birds near Sri Grama Devasthana Temple!", likes: 22, liked: true, time: "25m ago" },
    { id: "p3", author: "Kiran Gowda", text: "Swimming in the river and riding the Waterpark Giant Wheel!", likes: 19, liked: false, time: "1h ago" }
  ];

  var socialStore = {
    name: safeGet("np_name", "Gangadhar"),
    following: JSON.parse(safeGet("np_following", '["bot_ravi","bot_ananya"]')),
    followers: JSON.parse(safeGet("np_followers", '["bot_ravi","bot_kiran","bot_priya"]')),
    posts: JSON.parse(safeGet("np_posts", JSON.stringify(defaultPosts)))
  };
  var knownDirectory = { "bot_ravi": { name: "Ravi Kumar" }, "bot_ananya": { name: "Ananya S" }, "bot_kiran": { name: "Kiran Gowda" }, "bot_priya": { name: "Priya Hegde" } };

  function saveSocialState() {
    safeSet("np_name", socialStore.name); safeSet("np_following", JSON.stringify(socialStore.following));
    safeSet("np_followers", JSON.stringify(socialStore.followers)); safeSet("np_posts", JSON.stringify(socialStore.posts));
  }
  function getFollowStatus(targetId) {
    var iF = socialStore.following.indexOf(targetId) !== -1, fM = socialStore.followers.indexOf(targetId) !== -1;
    return (iF && fM) ? "MUTUAL" : (iF ? "FOLLOWING" : (fM ? "FOLLOWER" : "NONE"));
  }
  function toggleFollowUser(targetId, targetName) {
    var idx = socialStore.following.indexOf(targetId), nowF = false;
    if (idx === -1) { socialStore.following.push(targetId); nowF = true; showToast("Following " + targetName + "!"); }
    else { socialStore.following.splice(idx, 1); showToast("Unfollowed " + targetName); }
    saveSocialState(); refreshDashboardSocialUI();
    if (mqttClient && mqttClient.connected) mqttClient.publish(EVENT_TOPIC, JSON.stringify({ type: nowF ? "follow" : "unfollow", from: myId, fromName: socialStore.name, target: targetId }));
    if (remotePlayers[targetId]) updatePlayerHeadBadge(remotePlayers[targetId], targetId);
  }

  function refreshDashboardSocialUI() {
    var nameInput = document.getElementById("player-name-input");
    if (nameInput && !nameInput.value) nameInput.value = socialStore.name;
    if (document.getElementById("stat-following")) document.getElementById("stat-following").textContent = socialStore.following.length;
    if (document.getElementById("stat-followers")) document.getElementById("stat-followers").textContent = socialStore.followers.length;
    if (document.getElementById("stat-posts")) document.getElementById("stat-posts").textContent = socialStore.posts.length;

    var peopleBox = document.getElementById("ig-people-list");
    if (peopleBox) {
      var allIds = Object.keys(knownDirectory);
      Object.keys(remotePlayers).forEach(function(pid) { if (allIds.indexOf(pid) === -1) allIds.push(pid); });
      var pHtml = "";
      for (var i = 0; i < allIds.length; i++) {
        var pid = allIds[i], pName = remotePlayers[pid] ? remotePlayers[pid].name : knownDirectory[pid].name;
        var st = getFollowStatus(pid), isF = (st === "FOLLOWING" || st === "MUTUAL");
        var tagHtml = st === "MUTUAL" ? "<span class='ig-tag mutual'>Mutual</span>" : (st === "FOLLOWER" ? "<span class='ig-tag follower'>Follows You</span>" : "");
        pHtml += "<div class='ig-person-row'><div><div class='ig-person-name'>" + pName + " " + tagHtml + "</div><div class='ig-person-sub'>" + (remotePlayers[pid] ? "Online in Village" : "Village Member") + "</div></div>" +
          "<button class='ig-follow-btn" + (isF ? " active" : "") + "' data-fpid='" + pid + "' data-fname='" + pName + "' type='button'>" + (isF ? "Following" : "Follow") + "</button></div>";
      }
      peopleBox.innerHTML = pHtml;
      peopleBox.querySelectorAll(".ig-follow-btn").forEach(function(btn) { btn.addEventListener("click", function() { toggleFollowUser(this.getAttribute("data-fpid"), this.getAttribute("data-fname")); }); });
    }

    var feedBox = document.getElementById("ig-feed-list");
    if (feedBox) {
      var fHtml = "";
      for (var p = 0; p < socialStore.posts.length; p++) {
        var post = socialStore.posts[p];
        fHtml += "<div class='ig-post-card'><div class='ig-post-head'><b>" + post.author + "</b><span>" + post.time + "</span></div><div class='ig-post-body'>" + post.text + "</div>" +
          "<button class='ig-like-btn" + (post.liked ? " liked" : "") + "' data-post-idx='" + p + "' type='button'>" + (post.liked ? "♥ Liked (" : "♡ Like (") + post.likes + ")</button></div>";
      }
      feedBox.innerHTML = fHtml;
      feedBox.querySelectorAll(".ig-like-btn").forEach(function(btn) {
        btn.addEventListener("click", function() {
          var idx = parseInt(this.getAttribute("data-post-idx"), 10), item = socialStore.posts[idx];
          if (item) { item.liked = !item.liked; item.likes += item.liked ? 1 : -1; saveSocialState(); refreshDashboardSocialUI(); }
        });
      });
    }
  }

  var postSubmitBtn = document.getElementById("ig-post-submit");
  if (postSubmitBtn) postSubmitBtn.addEventListener("click", function() {
    var inp = document.getElementById("ig-post-input"), txt = inp ? (inp.value || "").trim() : ""; if (!txt) return;
    var nameEl = document.getElementById("player-name-input"), curName = (nameEl && nameEl.value.trim()) ? nameEl.value.trim() : socialStore.name;
    socialStore.name = curName; socialStore.posts.unshift({ id: "p_" + Date.now(), author: curName, text: txt, likes: 1, liked: true, time: "Just now" });
    if (inp) inp.value = ""; saveSocialState(); refreshDashboardSocialUI(); showToast("Posted to Village Feed!");
  });
  refreshDashboardSocialUI();

  // 3. Game Launch Bridge
  window.launchGameNow = function(mode) {
    playMode = mode || "single";
    window.startHeartTouchingMusic();
    var nameInput = document.getElementById("player-name-input"), codeInput = document.getElementById("family-code-input");
    var rn = nameInput ? (nameInput.value || "").trim() : "", rc = codeInput ? (codeInput.value || "").trim().replace(/[^a-zA-Z0-9_-]/g, "").toUpperCase() : "";
    if (rn) { socialStore.name = rn; saveSocialState(); }
    familyRoomCode = rc || "FAMILY101";

    if (document.getElementById("join-overlay")) document.getElementById("join-overlay").style.display = "none";
    if (document.getElementById("radar-wrap")) document.getElementById("radar-wrap").style.display = "block";
    if (zoneStatusEl) zoneStatusEl.style.display = "block";
    if (document.getElementById("pubg-top-right")) document.getElementById("pubg-top-right").style.display = "flex";

    for (var s = 0; s < screens.length; s++) if (screens[s].iframe) sendYTCommand(screens[s].iframe, "playVideo");

    var micBtn = document.getElementById("mic-btn");
    if (playMode === "friends") {
      if (micBtn) micBtn.style.display = "flex";
      if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
        navigator.mediaDevices.getUserMedia({ audio: true, video: false })
          .then(function(stream) { outgoingAudioStream = stream; if (micBtn) micBtn.classList.add("active"); initMultiplayerAndVoice(); })
          .catch(function() { if (micBtn) micBtn.textContent = "L"; initMultiplayerAndVoice(); });
      } else initMultiplayerAndVoice();
    } else {
      if (micBtn) micBtn.style.display = "none";
      showToast("Welcome to Namma Grama 1000m Village!");
    }
    refreshPubgSquadUI();
  };

  if (window.PENDING_MODE) window.launchGameNow(window.PENDING_MODE);

  document.getElementById("settings-open-btn").addEventListener("click", function() { document.getElementById("settings-modal").classList.add("open"); });
  document.getElementById("close-settings-btn").addEventListener("click", function() { document.getElementById("settings-modal").classList.remove("open"); });
  document.getElementById("pubg-more-btn").addEventListener("click", function() { document.getElementById("pubg-dropdown-list").classList.toggle("open"); });

  // 4. 3D WebGL + CSS3D World (1000m Village, 15 Screens, Airplane, Real-Time Weather)
  if (!webglHost || !css3dHost || typeof THREE === "undefined") return;
  var renderer;
  try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, failIfMajorPerformanceCaveat: false }); }
  catch (e) { renderer = new THREE.WebGLRenderer({ antialias: false, alpha: true, failIfMajorPerformanceCaveat: false }); }
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  webglHost.appendChild(renderer.domElement);

  var cssRenderer = null;
  if (typeof THREE.CSS3DRenderer !== "undefined") {
    cssRenderer = new THREE.CSS3DRenderer(); cssRenderer.setSize(window.innerWidth, window.innerHeight);
    cssRenderer.domElement.style.position = "absolute"; cssRenderer.domElement.style.top = "0"; cssRenderer.domElement.style.left = "0";
    css3dHost.appendChild(cssRenderer.domElement);
  }

  var scene = new THREE.Scene(); scene.background = new THREE.Color(0x87c5eb); scene.fog = new THREE.FogExp2(0xc4e2f5, 0.0012);
  var camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.2, 1100); camera.rotation.order = "YXZ";
  var hemiLight = new THREE.HemisphereLight(0xdbeafe, 0x365314, 1.0); scene.add(hemiLight);
  var sunLight = new THREE.DirectionalLight(0xfffbeb, 1.35); sunLight.position.set(90, 140, -100); scene.add(sunLight);

  // Weather System
  var weatherMode = "auto", currentWeatherName = "SUNNY";
  document.getElementById("weather-select").addEventListener("change", function() { weatherMode = this.value; showToast("Weather: " + weatherMode.toUpperCase()); });
  var rainCount = 800, rainGeo = new THREE.BufferGeometry(), rainPos = new Float32Array(rainCount * 3);
  for (var r = 0; r < rainCount; r++) { rainPos[r * 3] = (Math.random() - 0.5) * 140; rainPos[r * 3 + 1] = Math.random() * 45; rainPos[r * 3 + 2] = (Math.random() - 0.5) * 140; }
  rainGeo.setAttribute("position", new THREE.BufferAttribute(rainPos, 3));
  var rainPoints = new THREE.Points(rainGeo, new THREE.PointsMaterial({ color: 0xe0f2fe, size: 0.35, transparent: true, opacity: 0.75 }));
  rainPoints.visible = false; scene.add(rainPoints);

  function updateRealTimeWeather(elapsedSec, dt) {
    var target = weatherMode === "auto" ? ["sunny", "sunset", "rain", "night"][Math.floor((elapsedSec / 45) % 4)] : weatherMode;
    var skyHex = 0x87c5eb, fogHex = 0xc4e2f5, sunInt = 1.35, hemiInt = 1.0, rainVis = false, label = "SUNNY";
    if (target === "sunset") { skyHex = 0xf97316; fogHex = 0xfdba74; sunInt = 1.15; hemiInt = 0.75; label = "SUNSET"; }
    else if (target === "rain") { skyHex = 0x475569; fogHex = 0x64748b; sunInt = 0.65; hemiInt = 0.6; rainVis = true; label = "RAINY"; }
    else if (target === "night") { skyHex = 0x090d16; fogHex = 0x0f172a; sunInt = 0.32; hemiInt = 0.35; label = "NIGHT"; }
    scene.background.lerp(new THREE.Color(skyHex), 0.03); scene.fog.color.lerp(new THREE.Color(fogHex), 0.03);
    sunLight.intensity += (sunInt - sunLight.intensity) * 0.05; hemiLight.intensity += (hemiInt - hemiLight.intensity) * 0.05;
    rainPoints.visible = rainVis;
    if (rainVis) {
      rainPoints.position.set(playerPos.x, 0, playerPos.z);
      var arr = rainPoints.geometry.attributes.position.array;
      for (var i = 1; i < arr.length; i += 3) { arr[i] -= 32 * dt; if (arr[i] < 0) arr[i] = 45; }
      rainPoints.geometry.attributes.position.needsUpdate = true;
    }
    if (currentWeatherName !== label) { currentWeatherName = label; document.getElementById("weather-badge-label").textContent = label; }
  }

  // Sky Airplane
  var airplaneGroup = new THREE.Group();
  (function() {
    var bm = new THREE.MeshStandardMaterial({ color: 0xf8fafc }), am = new THREE.MeshStandardMaterial({ color: 0xdc2626 });
    var fuse = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 14, 12), bm); fuse.rotation.x = Math.PI / 2; airplaneGroup.add(fuse);
    var nose = new THREE.Mesh(new THREE.ConeGeometry(1.1, 3.2, 12), am); nose.rotation.x = Math.PI / 2; nose.position.z = 8.6; airplaneGroup.add(nose);
    var wing = new THREE.Mesh(new THREE.BoxGeometry(18, 0.25, 3.2), bm); wing.position.set(0, 0.1, 1.0); airplaneGroup.add(wing);
    var tail = new THREE.Mesh(new THREE.BoxGeometry(0.3, 3.4, 2.5), am); tail.position.set(0, 1.8, -5.8); airplaneGroup.add(tail);
    scene.add(airplaneGroup);
  })();

  // Terrain, River & 3 Bridges
  var BRIDGE_XS = [-180, 0, 180];
  function smoothstep(e0, e1, x) { var t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); }
  function getRiverZ(x) { return -220.0 + Math.sin(x * 0.011) * 14.0; }
  function getBridgeHeight(x, z) {
    for (var i = 0; i < BRIDGE_XS.length; i++) {
      var bx = BRIDGE_XS[i];
      if (Math.abs(x - bx) <= 5.6) { var dz = Math.abs(z - getRiverZ(bx)); if (dz <= 25.0) return 0.95 + Math.cos((dz / 25.0) * (Math.PI * 0.5)) * 2.8; }
    }
    return -10;
  }
  function getTerrainHeight(x, z) {
    var rz = getRiverZ(x), distRiver = Math.abs(z - rz), edgeDist = Math.max(0, Math.max(Math.abs(x), Math.abs(z)) - 420);
    var mountains = Math.pow(edgeDist * 0.032, 1.55) * 22.0;
    var villageFlat = smoothstep(320, 260, Math.abs(x)) * smoothstep(-200, -175, z) * smoothstep(310, 260, z);
    var landH = 0.85 + mountains + (Math.sin(x * 0.02 + z * 0.018) * 2.2 + Math.cos(x * 0.04 - z * 0.03) * 1.1) * (1.0 - villageFlat);
    if (distRiver < 16.0) { var bankT = smoothstep(10.0, 16.0, distRiver); return -2.2 * (1.0 - bankT) + landH * bankT; }
    if (x > -126 && x < -94 && z > 120 && z < 146) return -1.4;
    return landH;
  }
  function getSurfaceHeight(x, z) { return Math.max(getTerrainHeight(x, z), getBridgeHeight(x, z)); }

  var terrainGeo = new THREE.PlaneGeometry(1000, 1000, 140, 140); terrainGeo.rotateX(-Math.PI / 2);
  var posAttr = terrainGeo.attributes.position, colors = new Float32Array(posAttr.count * 3);
  var cGrass = new THREE.Color(0x3f6212), cLush = new THREE.Color(0x4d7c0f), cRoad = new THREE.Color(0x8c7b6b), cShoulder = new THREE.Color(0x6b4e35), cSand = new THREE.Color(0xd6c7b2), cBed = new THREE.Color(0x1e3a3a), cMtn = new THREE.Color(0x57534e), tmpCol = new THREE.Color();
  for (var i = 0; i < posAttr.count; i++) {
    var vx = posAttr.getX(i), vz = posAttr.getZ(i), vy = getTerrainHeight(vx, vz); posAttr.setY(i, vy);
    var onNS = (Math.abs(vx) < 5.5 || Math.abs(vx + 180) < 5.5 || Math.abs(vx - 180) < 5.5) && vz > -380 && vz < 360;
    var onEW = (Math.abs(vz) < 5.5 || Math.abs(vz + 120) < 5.5 || Math.abs(vz - 95) < 5.5 || Math.abs(vz - 190) < 5.5) && Math.abs(vx) < 260;
    if (vy < -0.1) tmpCol.copy(cBed);
    else if (vy < 0.55) tmpCol.copy(cSand).lerp(cGrass, smoothstep(0.0, 0.55, vy));
    else if (onNS || onEW) tmpCol.copy(cRoad);
    else if (vy > 9.0) tmpCol.copy(cGrass).lerp(cMtn, smoothstep(9.0, 24.0, vy));
    else tmpCol.copy(cGrass).lerp(cLush, (Math.sin(vx * 0.08) + 1) * 0.5);
    colors[i * 3] = tmpCol.r; colors[i * 3 + 1] = tmpCol.g; colors[i * 3 + 2] = tmpCol.b;
  }
  terrainGeo.setAttribute("color", new THREE.BufferAttribute(colors, 3)); terrainGeo.computeVertexNormals();
  scene.add(new THREE.Mesh(terrainGeo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92 })));

  var riverPlane = new THREE.Mesh(new THREE.PlaneGeometry(1000, 90), new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.15, transparent: true, opacity: 0.85 }));
  riverPlane.rotation.x = -Math.PI / 2; riverPlane.position.set(0, 0.0, -220.0); scene.add(riverPlane);

  BRIDGE_XS.forEach(function(bx) {
    var rz = getRiverZ(bx), bg = new THREE.Group(); bg.position.set(bx, 0, rz);
    var dm = new THREE.MeshStandardMaterial({ color: 0x5c3a21 }), rm = new THREE.MeshStandardMaterial({ color: 0xd97706 });
    for (var s = 0; s < 24; s++) {
      var bz = ((s / 23) * 2 - 1) * 25.0, by = getBridgeHeight(bx, rz + bz) - 0.15;
      var pl = new THREE.Mesh(new THREE.BoxGeometry(10.8, 0.4, 2.15), dm); pl.position.set(0, by, bz); bg.add(pl);
      [-5.1, 5.1].forEach(function(px) { var rl = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.9, 2.15), rm); rl.position.set(px, by + 0.6, bz); bg.add(rl); });
    }
    scene.add(bg);
  });

  function makeSignTex(title, sub, bgHex, borderHex) {
    var c = document.createElement("canvas"); c.width = 512; c.height = 128;
    var ctx = c.getContext("2d"); ctx.fillStyle = bgHex || "#3e2723"; ctx.fillRect(0, 0, 512, 128);
    ctx.strokeStyle = borderHex || "#d97706"; ctx.lineWidth = 8; ctx.strokeRect(6, 6, 500, 116);
    ctx.fillStyle = "#ffffff"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.font = "bold 28px Georgia, serif"; ctx.fillText(title, 256, 48);
    ctx.fillStyle = borderHex || "#fcd34d"; ctx.font = "bold 17px Arial, sans-serif"; ctx.fillText(sub, 256, 92);
    return new THREE.CanvasTexture(c);
  }

  var timberMat = new THREE.MeshStandardMaterial({ color: 0x6b4423 }), stoneMat = new THREE.MeshStandardMaterial({ color: 0x78716c });
  var roofMat = new THREE.MeshStandardMaterial({ color: 0x8c3b24 }), creamWallMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7 });
  var graniteMat = new THREE.MeshStandardMaterial({ color: 0x1e293b }), goldMat = new THREE.MeshStandardMaterial({ color: 0xd97706 });
  var blueWallMat = new THREE.MeshStandardMaterial({ color: 0x1d4ed8 }), pinkWallMat = new THREE.MeshStandardMaterial({ color: 0xbe185d });
  var screenCutoutMat = new THREE.MeshBasicMaterial({ color: 0x000000, opacity: 0.0, transparent: true, blending: THREE.NoBlending });

  function addCollider(cx, cz, w, d) { colliders.push({ minX: cx - w * 0.5, maxX: cx + w * 0.5, minZ: cz - d * 0.5, maxZ: cz + d * 0.5 }); }

  // 15 Live Screens Builder
  function buildYouTubeEmbedUrl(videoId, unmuted) {
    return "https://www.youtube.com/embed/" + encodeURIComponent(videoId) + "?autoplay=1&mute=" + (unmuted ? "0" : "1") + "&loop=1&playlist=" + encodeURIComponent(videoId) + "&controls=1&playsinline=1&rel=0&enablejsapi=1";
  }

  function add15thScreen(id, label, category, px, py, pz, rotY, worldW, worldH, domW, domH, startIdx) {
    var cutout = new THREE.Mesh(new THREE.PlaneGeometry(worldW, worldH), screenCutoutMat);
    cutout.position.set(px, py, pz); cutout.rotation.y = rotY; scene.add(cutout);
    var frameBack = new THREE.Mesh(new THREE.BoxGeometry(worldW + 0.5, worldH + 0.5, 0.25), graniteMat);
    frameBack.position.set(px - Math.sin(rotY) * 0.16, py, pz - Math.cos(rotY) * 0.16); frameBack.rotation.y = rotY; scene.add(frameBack);

    var list = VIDEO_CHANNELS[category] || VIDEO_CHANNELS.movies, idx = (startIdx || 0) % list.length, wrapper = null, iframe = null;
    if (cssRenderer && typeof THREE.CSS3DObject !== "undefined") {
      wrapper = document.createElement("div");
      wrapper.style.width = domW + "px"; wrapper.style.height = domH + "px"; wrapper.style.background = "#0f172a"; wrapper.style.overflow = "hidden"; wrapper.style.pointerEvents = "auto";
      var banner = document.createElement("div");
      banner.style.width = domW + "px"; banner.style.height = "34px"; banner.style.lineHeight = "34px";
      banner.style.background = category === "news" ? "#dc2626" : (category === "reels" ? "#7c3aed" : "#0284c7");
      banner.style.color = "#fff"; banner.style.fontWeight = "900"; banner.style.fontSize = "14px"; banner.style.padding = "0 10px";
      banner.textContent = "● " + label + " — 24x7 LIVE"; wrapper.appendChild(banner);

      iframe = document.createElement("iframe");
      iframe.width = domW; iframe.height = (domH - 34); iframe.style.width = domW + "px"; iframe.style.height = (domH - 34) + "px";
      iframe.style.border = "0"; iframe.style.display = "block"; iframe.allow = "autoplay; encrypted-media; fullscreen";
      iframe.src = buildYouTubeEmbedUrl(list[idx].id, false); wrapper.appendChild(iframe);

      var cssObj = new THREE.CSS3DObject(wrapper);
      cssObj.position.set(px, py, pz); cssObj.rotation.y = rotY; cssObj.scale.set(worldW / domW, worldH / domH, 1); scene.add(cssObj);
    }
    screens.push({ id: id, label: label, category: category, x: px, z: pz, idx: idx, paused: false, elapsed: 0, domEl: wrapper, iframe: iframe, domW: domW, domH: domH });
  }

  function loadScreenTrack(scr, newIdx, unmuted) {
    var list = VIDEO_CHANNELS[scr.category] || VIDEO_CHANNELS.movies;
    scr.idx = (newIdx + list.length) % list.length; scr.paused = false; scr.elapsed = 0;
    if (scr.iframe) scr.iframe.src = buildYouTubeEmbedUrl(list[scr.idx].id, !!unmuted);
  }

  function buildShopBlock(title, sub, x, z, w, h, d, wallMat, signFace, bgHex, borderHex) {
    var gy = getSurfaceHeight(x, z), g = new THREE.Group(); g.position.set(x, gy, z);
    var body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat); body.position.y = h * 0.5; g.add(body); addCollider(x, z, w, d);
    var roof = new THREE.Mesh(new THREE.BoxGeometry(w + 1.6, 0.65, d + 1.6), roofMat); roof.position.y = h + 0.32; g.add(roof);
    var signW = (signFace === "E" || signFace === "W") ? Math.min(d - 1.5, 15) : Math.min(w - 1.5, 15);
    var sign = new THREE.Mesh(new THREE.BoxGeometry(signW, 1.6, 0.35), new THREE.MeshBasicMaterial({ map: makeSignTex(title, sub, bgHex, borderHex) }));
    if (signFace === "E") { sign.rotation.y = Math.PI * 0.5; sign.position.set(w * 0.5 + 0.25, h - 1.4, 0); }
    else if (signFace === "W") { sign.rotation.y = -Math.PI * 0.5; sign.position.set(-w * 0.5 - 0.25, h - 1.4, 0); }
    else if (signFace === "S") { sign.position.set(0, h - 1.4, d * 0.5 + 0.25); }
    else { sign.rotation.y = Math.PI; sign.position.set(0, h - 1.4, -d * 0.5 - 0.25); }
    g.add(sign); scene.add(g); return gy;
  }

  // Village Entrance & All Buildings + 15 Screens
  (function() {
    var ez = 65, gy = getSurfaceHeight(0, ez), g = new THREE.Group(); g.position.set(0, gy, ez);
    [-9, 9].forEach(function(px) { var col = new THREE.Mesh(new THREE.BoxGeometry(2.0, 9.5, 2.0), stoneMat); col.position.set(px, 4.75, 0); g.add(col); addCollider(px, ez, 2.0, 2.0); });
    var beam = new THREE.Mesh(new THREE.BoxGeometry(22.0, 2.2, 2.2), timberMat); beam.position.set(0, 10.6, 0); g.add(beam);
    var sign = new THREE.Mesh(new THREE.BoxGeometry(18.0, 1.8, 0.3), new THREE.MeshBasicMaterial({ map: makeSignTex("NAMMA GRAMA 3D VILLAGE", "1000m WORLD • 15 LIVE SCREENS", "#3e2723", "#f59e0b") }));
    sign.position.set(0, 10.6, 1.2); g.add(sign); scene.add(g);
  })();

  var gyTh = buildShopBlock("GRAND VILLAGE THEATER", "24x7 MOVIES • 100m SOUND", -194, -120, 16, 12.5, 24, timberMat, "E", "#881337", "#fbbf24");
  add15thScreen("scr1", "Grand Theater Screen 1", "movies", -194 + 8.35, gyTh + 5.6, -120, Math.PI * 0.5, 14.0, 7.6, 640, 360, 0);
  add15thScreen("scr2", "Theater Side Cinema 2", "movies", -194, gyTh + 5.6, -120 + 12.35, 0, 12.0, 6.8, 640, 360, 1);

  var gyNw = buildShopBlock("KANNADA LIVE NEWS", "24x7 LIVE NEWS • 100m SOUND", 194, -120, 16, 12.5, 24, timberMat, "W", "#991b1b", "#fef08a");
  add15thScreen("scr3", "Kannada Live News Studio", "news", 194 - 8.35, gyNw + 5.6, -120, -Math.PI * 0.5, 14.0, 7.6, 640, 360, 0);
  add15thScreen("scr4", "Breaking News Plaza TV", "news", 194, gyNw + 5.6, -120 + 12.35, 0, 12.0, 6.8, 640, 360, 1);

  var gyRl = buildShopBlock("VILLAGE REELS & SHORTS", "24x7 REELS • 100m SOUND", 0, 206, 22, 13.0, 14, timberMat, "N", "#581c87", "#38bdf8");
  add15thScreen("scr5", "Village Reels Main Wall", "reels", -4.5, gyRl + 5.6, 206 - 7.35, Math.PI, 6.2, 8.8, 360, 560, 0);
  add15thScreen("scr6", "Trending Shorts Screen 2", "reels", 4.5, gyRl + 5.6, 206 - 7.35, Math.PI, 6.2, 8.8, 360, 560, 1);

  var gyGp = buildShopBlock("GRAMA PANCHAYATH", "VILLAGE ADMINISTRATION", -26, 28, 22, 9.5, 16, creamWallMat, "E", "#1e3a8a", "#f59e0b");
  add15thScreen("scr7", "Panchayath Info TV", "news", -26 + 11.35, gyGp + 4.2, 28, Math.PI * 0.5, 9.0, 5.2, 560, 320, 2);

  var gySc = buildShopBlock("JVmandal VILLAGE SCHOOL", "SMART DIGITAL CAMPUS", -32, -28, 26, 9.5, 18, creamWallMat, "E", "#065f46", "#fde047");
  add15thScreen("scr8", "JVmandal Smart Class TV", "movies", -32 + 13.35, gySc + 4.2, -28, Math.PI * 0.5, 9.5, 5.4, 560, 320, 2);

  var gyBs = buildShopBlock("GRAMA BUS STAND", "ALL VILLAGE & CITY BUSES", 28, 28, 12, 7.5, 22, stoneMat, "W", "#b91c1c", "#fef08a");
  add15thScreen("scr9", "Bus Stand Live News TV", "news", 28 - 6.35, gyBs + 3.4, 28, -Math.PI * 0.5, 9.5, 5.2, 560, 320, 0);

  var gyTs = buildShopBlock("AMRUT TULYA TEA & BAKERY", "HOT MASALA TEA • SWEETS", 24, -24, 12, 7.5, 16, timberMat, "W", "#3e2723", "#f59e0b");
  teashopSpots.push({ x: 16, z: -24, name: "Amrut Tulya Tea Shop" });
  add15thScreen("scr10", "Tea Shop Entertainment TV", "reels", 24 - 6.35, gyTs + 3.4, -24, -Math.PI * 0.5, 8.5, 4.8, 560, 320, 2);

  var gySm = buildShopBlock("VILLAGE SUPERMART", "ALL PRODUCTS • REAL BUY", 28, 95, 16, 10.0, 20, timberMat, "W", "#065f46", "#34d399");
  add15thScreen("scr11", "SuperMart Promo Cinema", "movies", 28 - 8.35, gySm + 4.5, 95, -Math.PI * 0.5, 10.5, 5.8, 560, 320, 3);

  var gyHs = buildShopBlock("PRIMARY HEALTH HOSPITAL", "24x7 VILLAGE MEDICAL CARE", -28, 95, 18, 9.5, 18, creamWallMat, "E", "#0369a1", "#ffffff");
  add15thScreen("scr12", "Health Awareness Screen", "news", -28 + 9.35, gyHs + 4.2, 95, Math.PI * 0.5, 9.5, 5.2, 560, 320, 1);

  var gySk = buildShopBlock("ROYAL SILK & TEXTILES", "KARNATAKA SAREE & FASHION", 95, -28, 18, 9.5, 18, pinkWallMat, "W", "#831843", "#fbcfe8");
  add15thScreen("scr13", "Fashion & Reels Display", "reels", 95 - 9.35, gySk + 4.2, -28, -Math.PI * 0.5, 9.5, 5.2, 560, 320, 0);

  buildShopBlock("KRISHNA AGRO & HARDWARE", "SEEDS • TOOLS • TRACTORS", -95, -28, 18, 8.5, 16, blueWallMat, "E", "#1e3a8a", "#fde047");
  buildShopBlock("GRAMA POLICE CHOWKI", "VILLAGE SAFETY & HELP", 95, 95, 14, 7.5, 14, creamWallMat, "W", "#1e293b", "#f59e0b");
  buildShopBlock("VILLAGE LIBRARY & POST", "BOOKS • DIGITAL SEVA", -95, 95, 16, 8.0, 14, timberMat, "E", "#78350f", "#fef3c7");

  // Temple (Screen #14) & Park
  (function() {
    var tx = -95, tz = 28, gy = getSurfaceHeight(tx, tz), g = new THREE.Group(); g.position.set(tx, gy, tz);
    var hall = new THREE.Mesh(new THREE.BoxGeometry(16, 6.5, 16), stoneMat); hall.position.y = 3.25; g.add(hall); addCollider(tx, tz, 16, 16);
    for (var tier = 0; tier < 5; tier++) { var sz = 11 - tier * 1.9, step = new THREE.Mesh(new THREE.BoxGeometry(sz, 1.8, sz), goldMat); step.position.y = 7.4 + tier * 1.7; g.add(step); }
    var sign = new THREE.Mesh(new THREE.BoxGeometry(14.0, 1.6, 0.35), new THREE.MeshBasicMaterial({ map: makeSignTex("SRI GRAMA DEVASTHANA", "ANCIENT VILLAGE TEMPLE", "#7c2d12", "#facc15") }));
    sign.position.set(0, 5.8, 8.2); g.add(sign); scene.add(g);
    add15thScreen("scr14", "Temple Cultural Live Screen", "movies", tx + 8.35, gy + 3.4, tz, Math.PI * 0.5, 8.5, 4.8, 560, 320, 0);
  })();

  var parkSwingPivot = null;
  (function() {
    var px = 95, pz = 28, gy = getSurfaceHeight(px, pz), g = new THREE.Group(); g.position.set(px, gy, pz);
    var basin = new THREE.Mesh(new THREE.CylinderGeometry(5.5, 6.0, 0.9, 20), stoneMat); basin.position.y = 0.45; g.add(basin);
    var water = new THREE.Mesh(new THREE.CylinderGeometry(5.1, 5.1, 0.95, 20), new THREE.MeshBasicMaterial({ color: 0x38bdf8 })); water.position.y = 0.48; g.add(water);
    parkSwingPivot = new THREE.Group(); parkSwingPivot.position.set(10, 4.1, 0);
    var seat = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.12, 0.5), goldMat); seat.position.set(0, -2.8, 0); parkSwingPivot.add(seat); g.add(parkSwingPivot);
    var sign = new THREE.Mesh(new THREE.BoxGeometry(12.0, 1.5, 0.35), new THREE.MeshBasicMaterial({ map: makeSignTex("VILLAGE GREEN PARK", "GARDEN • FOUNTAIN • SWINGS", "#14532d", "#86efac") }));
    sign.position.set(0, 3.8, 12); g.add(sign); scene.add(g);
  })();

  // Waterpark (Screen #15)
  var ferrisWheelGroup = null;
  (function() {
    var wx = -110, wz = 133, g = new THREE.Group(); g.position.set(wx, 0.85, wz);
    var poolWater = new THREE.Mesh(new THREE.BoxGeometry(31, 0.2, 25), new THREE.MeshStandardMaterial({ color: 0x0ea5e9, transparent: true, opacity: 0.85 }));
    poolWater.position.set(0, -0.7, 0); g.add(poolWater);
    ferrisWheelGroup = new THREE.Group(); ferrisWheelGroup.position.set(10, 15, -14);
    ferrisWheelGroup.add(new THREE.Mesh(new THREE.TorusGeometry(11, 0.28, 8, 24), graniteMat));
    for (var sp = 0; sp < 8; sp++) { var ang = (sp / 8) * Math.PI * 2, spoke = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 22, 6), graniteMat); spoke.rotation.z = ang; ferrisWheelGroup.add(spoke); }
    g.add(ferrisWheelGroup);
    var sign = new THREE.Mesh(new THREE.BoxGeometry(18.0, 1.8, 0.35), new THREE.MeshBasicMaterial({ map: makeSignTex("AQUA SPLASH WATERPARK", "SWIMMING POOL • GIANT WHEEL", "#0369a1", "#38bdf8") }));
    sign.position.set(0, 6.5, -16); g.add(sign); scene.add(g);
    add15thScreen("scr15", "Waterpark Mega Screen 15", "reels", wx + 18, 0.85 + 5.2, wz, -Math.PI * 0.5, 11.0, 6.2, 560, 320, 1);
  })();

  // Trees, Animals, Birds, Vehicles & 5 Hidden Boxes
  var barkMat = new THREE.MeshStandardMaterial({ color: 0x4a3525 }), leafMat = new THREE.MeshStandardMaterial({ color: 0x2d5a27 });
  for (var ti = 0; ti < 140; ti++) {
    var tx = (Math.random() - 0.5) * 880, tz = (Math.random() - 0.5) * 880;
    if ((Math.abs(tx) < 135 && Math.abs(tz) < 155) || Math.abs(tz - getRiverZ(tx)) < 18.0) continue;
    var tg = new THREE.Group(); tg.position.set(tx, getTerrainHeight(tx, tz) - 0.1, tz);
    var trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.44, 4.4, 6), barkMat); trunk.position.y = 2.2; tg.add(trunk);
    var crown = new THREE.Mesh(new THREE.DodecahedronGeometry(2.8, 1), leafMat); crown.position.y = 5.2; tg.add(crown); scene.add(tg);
  }

  var roamingAnimals = [], animalMats = [new THREE.MeshStandardMaterial({ color: 0xf8fafc }), new THREE.MeshStandardMaterial({ color: 0x5c3317 })];
  for (var ai = 0; ai < 14; ai++) {
    var ax = -220 + (ai % 6) * 85, az = -165 - Math.floor(ai / 6) * 18, ag = new THREE.Group(); ag.position.set(ax, getSurfaceHeight(ax, az), az);
    var body = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.3, 1.1, 8), animalMats[ai % 2]); body.rotation.x = Math.PI / 2; body.position.y = 0.85; ag.add(body);
    scene.add(ag); roamingAnimals.push({ mesh: ag, speed: 1.1 });
  }

  var birds = [], birdWingMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, side: THREE.DoubleSide });
  for (var b = 0; b < 24; b++) {
    var bg = new THREE.Group(), lw = new THREE.Mesh(new THREE.PlaneGeometry(0.85, 0.32), birdWingMat), rw = new THREE.Mesh(new THREE.PlaneGeometry(0.85, 0.32), birdWingMat);
    lw.rotation.x = -Math.PI / 2; lw.position.x = -0.42; bg.add(lw); rw.rotation.x = -Math.PI / 2; rw.position.x = 0.42; bg.add(rw);
    scene.add(bg); birds.push({ group: bg, lw: lw, rw: rw, cx: ((b % 6) - 2.5) * 95, cz: (Math.floor(b / 6) - 2) * 110, alt: 24 + (b % 4) * 4, phase: b });
  }

  var tireMat = new THREE.MeshStandardMaterial({ color: 0x18181b });
  [{ name: "8-Seater Family SUV", color: 0x1e3a8a, x: -3.5, z: 54 }, { name: "Village Royal Van", color: 0xf8fafc, x: 3.5, z: 44 }, { name: "Safari 4x4 Jeep", color: 0x065f46, x: -3.5, z: -8 }].forEach(function(sp) {
    var root = new THREE.Group(), bm = new THREE.MeshStandardMaterial({ color: sp.color, metalness: 0.5, roughness: 0.35 });
    var lower = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.82, 5.4), bm); lower.position.y = 0.86; root.add(lower);
    var cabin = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.78, 3.8), bm); cabin.position.set(0, 1.64, 0.25); root.add(cabin);
    var wheels = [];
    [{ x: -1.18, z: -1.65, front: true }, { x: 1.18, z: -1.65, front: true }, { x: -1.18, z: 1.65, front: false }, { x: 1.18, z: 1.65, front: false }].forEach(function(wo) {
      var steer = new THREE.Group(); steer.position.set(wo.x, 0.45, wo.z);
      var tire = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.28, 10), tireMat); tire.rotation.z = Math.PI * 0.5;
      steer.add(tire); root.add(steer); wheels.push({ steer: steer, spin: tire, front: wo.front });
    });
    var y = getSurfaceHeight(sp.x, sp.z); root.position.set(sp.x, y, sp.z); scene.add(root);
    vehicles.push({ name: sp.name, mesh: root, wheels: wheels, pos: new THREE.Vector3(sp.x, y, sp.z), yaw: 0, speed: 0, steerAngle: 0, driverId: null });
  });

  var fiveLowBudgetDeals = [
    { name: "USB Flexible LED Reading Light", price: "Rs. 99", store: "Flipkart Low-Budget Deal", url: "https://www.flipkart.com/search?q=usb+led+light+under+100" },
    { name: "Foldable Mobile Stand Holder", price: "Rs. 129", store: "Amazon.in Budget Pick", url: "https://www.amazon.in/s?k=mobile+stand+under+150" },
    { name: "Wired Bass Earphones with Mic", price: "Rs. 179", store: "Amazon.in Under Rs.199", url: "https://www.amazon.in/s?k=wired+earphones+under+200" },
    { name: "Mini Gorilla Tripod for Mobile", price: "Rs. 199", store: "Flipkart Trending Deal", url: "https://www.flipkart.com/search?q=mini+tripod+under+200" },
    { name: "Digital LED Sports Wrist Watch", price: "Rs. 189", store: "Amazon.in Budget Fashion", url: "https://www.amazon.in/s?k=led+digital+watch+under+200" }
  ];
  var woodBoxMat = new THREE.MeshStandardMaterial({ color: 0xb45309 }), goldBandMat = new THREE.MeshStandardMaterial({ color: 0xfacc15 });
  [[0, 12], [-65, 0], [65, 0], [-145, -120], [145, -120]].forEach(function(pt, idx) {
    var by = getSurfaceHeight(pt[0], pt[1]) + 0.55, g = new THREE.Group(); g.position.set(pt[0], by, pt[1]);
    g.add(new THREE.Mesh(new THREE.BoxGeometry(1.05, 1.05, 1.05), woodBoxMat));
    g.add(new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.1, 0.22), goldBandMat));
    g.add(new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.1, 1.1), goldBandMat));
    scene.add(g); hiddenBoxes.push({ idx: idx, group: g, x: pt[0], z: pt[1], baseY: by, deal: fiveLowBudgetDeals[idx], cooldown: 0 });
  });

  var shopFullCatalog = [
    { name: "boAt / Noise Smart Watch", price: "Rs. 1,299", store: "Amazon.in Official", url: "https://www.amazon.in/s?k=smartwatch" },
    { name: "TWS Wireless Bluetooth Earbuds", price: "Rs. 899", store: "Flipkart Assured", url: "https://www.flipkart.com/search?q=tws+earbuds" },
    { name: "Latest 5G Smartphone Offers", price: "Rs. 11,999", store: "Amazon.in Best Seller", url: "https://www.amazon.in/s?k=5g+smartphones" },
    { name: "Men & Women Stylish Sneakers", price: "Rs. 699", store: "Flipkart Fashion", url: "https://www.flipkart.com/search?q=sneakers" }
  ];

  // 5. Media Controls & Modals
  var activeScreen = null, joyMediaPad = document.getElementById("joystick-media-pad");
  var jmPauseBtn = document.getElementById("jm-pause-btn"), jmSkipBtn = document.getElementById("jm-skip-btn"), jmChangeBtn = document.getElementById("jm-change-btn"), jmFullBtn = document.getElementById("jm-full-btn");
  var fsOverlay = document.getElementById("fullscreen-overlay"), fsSlot = document.getElementById("fs-video-slot"), fsScreen = null;

  function syncPauseLabel() { if (activeScreen && jmPauseBtn) jmPauseBtn.textContent = activeScreen.paused ? "Play" : "Pause"; }
  function setNearestActiveScreen(scr) {
    if (activeScreen === scr) return;
    activeScreen = scr;
    for (var i = 0; i < screens.length; i++) if (screens[i] !== scr && screens[i].iframe) sendYTCommand(screens[i].iframe, "mute");
    if (!scr) { if (joyMediaPad) joyMediaPad.classList.remove("visible"); return; }
    if (scr.iframe) { sendYTCommand(scr.iframe, "unMute"); if (!scr.paused) sendYTCommand(scr.iframe, "playVideo"); }
    syncPauseLabel(); if (joyMediaPad) joyMediaPad.classList.add("visible");
  }

  jmPauseBtn.addEventListener("click", function() { if (!activeScreen) return; activeScreen.paused = !activeScreen.paused; sendYTCommand(activeScreen.iframe, activeScreen.paused ? "pauseVideo" : "playVideo"); syncPauseLabel(); });
  jmSkipBtn.addEventListener("click", function() { if (!activeScreen) return; activeScreen.elapsed += 10; sendYTCommand(activeScreen.iframe, "seekTo", [activeScreen.elapsed, true]); });
  jmChangeBtn.addEventListener("click", function() { if (!activeScreen) return; loadScreenTrack(activeScreen, activeScreen.idx + 1, true); syncPauseLabel(); });
  jmFullBtn.addEventListener("click", function() {
    if (!activeScreen) return; fsScreen = activeScreen;
    var list = VIDEO_CHANNELS[fsScreen.category] || VIDEO_CHANNELS.movies;
    document.getElementById("fs-title").textContent = fsScreen.label + " — " + list[fsScreen.idx].title;
    if (fsScreen.domEl && fsSlot) {
      fsScreen.domEl.style.transform = "none"; fsScreen.domEl.style.position = "relative"; fsScreen.domEl.style.width = "100%"; fsScreen.domEl.style.height = "100%";
      if (fsScreen.iframe) { fsScreen.iframe.style.width = "100%"; fsScreen.iframe.style.height = "calc(100% - 34px)"; }
      fsSlot.appendChild(fsScreen.domEl);
    }
    fsOverlay.classList.add("open");
  });
  document.getElementById("fs-change-btn").addEventListener("click", function() {
    if (!fsScreen) return; loadScreenTrack(fsScreen, fsScreen.idx + 1, true);
    var list = VIDEO_CHANNELS[fsScreen.category] || VIDEO_CHANNELS.movies;
    document.getElementById("fs-title").textContent = fsScreen.label + " — " + list[fsScreen.idx].title;
  });
  document.getElementById("exit-fs-btn").addEventListener("click", function() {
    fsOverlay.classList.remove("open");
    if (fsScreen && cssRenderer && fsScreen.domEl) {
      fsScreen.domEl.style.position = "absolute"; fsScreen.domEl.style.width = fsScreen.domW + "px"; fsScreen.domEl.style.height = fsScreen.domH + "px";
      if (fsScreen.iframe) { fsScreen.iframe.style.width = fsScreen.domW + "px"; fsScreen.iframe.style.height = (fsScreen.domH - 34) + "px"; }
      cssRenderer.domElement.firstChild.appendChild(fsScreen.domEl);
    }
    fsScreen = null;
  });

  var productModal = document.getElementById("product-modal"), productModalTitle = document.getElementById("product-modal-title"), productModalList = document.getElementById("product-modal-list"), shopAutoOpened = false;
  function openSingleHiddenBoxDeal(boxObj) {
    boxObj.cooldown = 30.0; boxObj.group.visible = false; var d = boxObj.deal;
    productModalTitle.textContent = "Hidden Box Opened! (Low-Budget Deal)";
    productModalList.innerHTML = "<div class='shop-item'><div><div class='shop-item-name'>" + d.name + "</div><div class='shop-item-price'>" + d.price + "</div><div class='shop-item-store'>" + d.store + "</div></div><a class='buy-now-btn' href='" + d.url + "' rel='noopener noreferrer' target='_blank'>Buy Now</a></div>";
    productModal.classList.add("open");
  }
  function openShoppingStoreModal() {
    productModalTitle.textContent = "Village SuperMart (All Products)";
    var html = "";
    for (var i = 0; i < shopFullCatalog.length; i++) {
      var p = shopFullCatalog[i];
      html += "<div class='shop-item'><div><div class='shop-item-name'>" + p.name + "</div><div class='shop-item-price'>" + p.price + "</div><div class='shop-item-store'>" + p.store + "</div></div><a class='buy-now-btn' href='" + p.url + "' rel='noopener noreferrer' target='_blank'>Real Buy</a></div>";
    }
    productModalList.innerHTML = html; productModal.classList.add("open");
  }
  document.getElementById("close-product-modal").addEventListener("click", function() { productModal.classList.remove("open"); });

  // 6. Auto-Bots (<10 Players) + 1000-Player Match + PUBG Top-4 HUD
  var botProfiles = [
    { id: "bot_1", name: "Arjun_KA", color: 0xdc2626, x: -12, z: 38 }, { id: "bot_2", name: "Kavya_BLR", color: 0xdb2777, x: 14, z: 32 },
    { id: "bot_3", name: "Siddharth", color: 0x059669, x: -45, z: 10 }, { id: "bot_4", name: "Megha_MYS", color: 0x7c3aed, x: 42, z: -12 },
    { id: "bot_5", name: "Karthik_07", color: 0xd97706, x: -160, z: -115 }, { id: "bot_6", name: "Deepa_VLG", color: 0x0284c7, x: 160, z: -115 },
    { id: "bot_7", name: "Darshan_3D", color: 0x4f46e5, x: 0, z: 165 }, { id: "bot_8", name: "Sneha_R", color: 0xe11d48, x: -85, z: 35 },
    { id: "bot_9", name: "Vikram_IN", color: 0x0d9488, x: 85, z: 35 }
  ];

  function createPlayerBadgeSprite(name, followState, isBot) {
    var c = document.createElement("canvas"); c.width = 512; c.height = 156;
    var ctx = c.getContext("2d"); ctx.fillStyle = "rgba(15, 23, 42, 0.9)"; ctx.beginPath(); ctx.roundRect(24, 14, 464, 118, 44); ctx.fill();
    var borderCol = isBot ? "#a855f7" : "#38bdf8", tagText = isBot ? "● VILLAGE BOT" : "+ NOT FOLLOWING", tagCol = isBot ? "#d8b4fe" : "#94a3b8";
    if (!isBot) {
      if (followState === "MUTUAL") { borderCol = "#22c55e"; tagText = "⇄ MUTUAL FOLLOWER"; tagCol = "#4ade80"; }
      else if (followState === "FOLLOWING") { borderCol = "#f59e0b"; tagText = "★ FOLLOWING"; tagCol = "#fbbf24"; }
      else if (followState === "FOLLOWER") { borderCol = "#ec4899"; tagText = "♥ FOLLOWS YOU"; tagCol = "#f472b6"; }
    }
    ctx.strokeStyle = borderCol; ctx.lineWidth = 6; ctx.stroke();
    ctx.fillStyle = "#ffffff"; ctx.font = "bold 38px Arial, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(name, 256, 54);
    ctx.fillStyle = tagCol; ctx.font = "bold 24px Arial, sans-serif"; ctx.fillText(tagText, 256, 98);
    var sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthTest: false }));
    sp.scale.set(2.4, 0.72, 1); sp.position.set(0, 2.45, 0); return sp;
  }

  function updatePlayerHeadBadge(rp, pid) {
    if (!rp || !rp.mesh) return;
    if (rp.badge) rp.mesh.remove(rp.badge);
    rp.badge = createPlayerBadgeSprite(rp.name, getFollowStatus(pid), false); rp.mesh.add(rp.badge);
  }

  function buildCharacterMesh(pid, name, jacketHex, isBot) {
    var g = new THREE.Group();
    var torso = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.19, 0.68, 10), new THREE.MeshStandardMaterial({ color: jacketHex || 0x2563eb })); torso.position.y = 1.16; g.add(torso);
    var head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 12), new THREE.MeshStandardMaterial({ color: 0xc2834c })); head.position.y = 1.66; g.add(head);
    var ring = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.72, 24), new THREE.MeshBasicMaterial({ color: isBot ? 0xc084fc : 0x38bdf8, side: THREE.DoubleSide })); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.06; g.add(ring);
    var badge = createPlayerBadgeSprite(name, getFollowStatus(pid), isBot); g.add(badge); scene.add(g);
    return { mesh: g, badge: badge };
  }

  botProfiles.forEach(function(bp, idx) {
    var built = buildCharacterMesh(bp.id, bp.name, bp.color, true); built.mesh.position.set(bp.x, getSurfaceHeight(bp.x, bp.z), bp.z);
    aiBots.push({ id: bp.id, name: bp.name, mesh: built.mesh, yaw: idx * 0.8, speed: 2.6, timer: idx * 2 });
  });

  function syncAutoBotsVisibility() {
    var needed = Math.max(0, MIN_POPULATED_PLAYERS - (1 + Object.keys(remotePlayers).length));
    for (var i = 0; i < aiBots.length; i++) aiBots[i].mesh.visible = (i < needed);
    return needed;
  }

  var badgeColors = ["#facc15", "#38bdf8", "#4ade80", "#f472b6"];
  function refreshPubgSquadUI() {
    var activeBots = syncAutoBotsVisibility();
    var allList = [{ id: myId, name: socialStore.name + " (You)", isSelf: true, x: playerPos.x, z: playerPos.z }];
    Object.keys(remotePlayers).forEach(function(pid) { var rp = remotePlayers[pid]; allList.push({ id: pid, name: rp.name, isSelf: false, x: rp.mesh.position.x, z: rp.mesh.position.z }); });
    for (var b = 0; b < activeBots; b++) { var bt = aiBots[b]; allList.push({ id: bt.id, name: bt.name + " [BOT]", isSelf: false, x: bt.mesh.position.x, z: bt.mesh.position.z }); }

    document.getElementById("match-count-label").textContent = "MATCH (" + allList.length + "/" + MAX_MATCH_PLAYERS + ")";
    function makeRowHtml(item, rankIdx) {
      var col = badgeColors[rankIdx % badgeColors.length];
      var actionBtn = item.isSelf ? "<span style='font-size:9px;color:#4ade80;font-weight:800;'>YOU</span>"
        : "<button class='pubg-mini-meet' data-tx='" + item.x + "' data-tz='" + item.z + "' data-tname='" + item.name + "' type='button'>Meet</button>";
      return "<div class='pubg-player-row'><div class='pubg-p-left'><span class='pubg-num-badge' style='background:" + col + ";'>" + (rankIdx + 1) + "</span><span class='pubg-p-name'>" + item.name + "</span></div>" + actionBtn + "</div>";
    }
    var topHtml = ""; for (var i = 0; i < Math.min(4, allList.length); i++) topHtml += makeRowHtml(allList[i], i);
    document.getElementById("pubg-top4-list").innerHTML = topHtml;
    var restHtml = ""; for (var j = 4; j < allList.length; j++) restHtml += makeRowHtml(allList[j], j);
    document.getElementById("pubg-dropdown-list").innerHTML = restHtml;

    var rem = Math.max(0, allList.length - 4), moreBtn = document.getElementById("pubg-more-btn");
    moreBtn.style.display = rem > 0 ? "block" : "none"; moreBtn.textContent = "+ " + rem + " More Players ▼";
    document.querySelectorAll(".pubg-mini-meet").forEach(function(btn) {
      btn.addEventListener("click", function() {
        if (activeVehicle) exitCurrentVehicle();
        var tx = parseFloat(this.getAttribute("data-tx")) + 2.5, tz = parseFloat(this.getAttribute("data-tz")) + 2.5;
        playerPos.set(tx, getSurfaceHeight(tx, tz) + 1.72, tz); publishMyState(); showToast("Moved near " + this.getAttribute("data-tname") + "!");
      });
    });
  }

  function removeRemotePlayer(pid) {
    var rp = remotePlayers[pid]; if (!rp) return; scene.remove(rp.mesh);
    if (rp.audioEl) { rp.audioEl.pause(); rp.audioEl.srcObject = null; if (rp.audioEl.parentNode) rp.audioEl.parentNode.removeChild(rp.audioEl); }
    if (activeCalls[pid]) { try { activeCalls[pid].close(); } catch (e) {} delete activeCalls[pid]; }
    delete remotePlayers[pid]; refreshPubgSquadUI();
  }
  function attachVoiceStream(pid, stream) {
    var rp = remotePlayers[pid]; if (!rp) return;
    if (rp.audioEl) { rp.audioEl.srcObject = stream; rp.audioEl.play().catch(function() {}); return; }
    var el = document.createElement("audio"); el.autoplay = true; el.playsInline = true; el.volume = 1.0; el.srcObject = stream;
    document.body.appendChild(el); el.play().catch(function() {}); rp.audioEl = el;
  }

  function initMultiplayerAndVoice() {
    TOPIC_PREFIX = "animalsbazar/village1000/v12/" + familyRoomCode + "/";
    PLAYER_TOPIC = TOPIC_PREFIX + "players/" + myId; EVENT_TOPIC = TOPIC_PREFIX + "events";
    if (typeof Peer !== "undefined") {
      try {
        myPeer = new Peer("v1000_" + familyRoomCode + "_" + myId, { config: { iceServers: [{ urls: "stun:stun.l.google.com:19302" }, { urls: "turn:openrelay.metered.ca:80", username: "openrelayproject", credential: "openrelayproject" }] } });
        myPeer.on("call", function(call) { var cPid = call.peer.replace("v1000_" + familyRoomCode + "_", ""); activeCalls[cPid] = call; call.answer(outgoingAudioStream || undefined); call.on("stream", function(s) { attachVoiceStream(cPid, s); }); });
      } catch (e) {}
    }
    if (typeof mqtt !== "undefined") {
      try {
        mqttClient = mqtt.connect("wss://broker.emqx.io:8084/mqtt", { clientId: "v1000_" + myId, clean: true, keepalive: 15, will: { topic: PLAYER_TOPIC, payload: JSON.stringify({ offline: true }), qos: 0, retain: false } });
        mqttClient.on("connect", function() { mqttClient.subscribe(TOPIC_PREFIX + "players/+"); mqttClient.subscribe(EVENT_TOPIC); publishMyState(); mqttClient.publish(EVENT_TOPIC, JSON.stringify({ type: "hello", from: myId })); });
        mqttClient.on("message", function(topic, buf) {
          var data; try { data = JSON.parse(buf.toString()); } catch (e) { return; }
          if (topic === EVENT_TOPIC) {
            if (data.type === "hello" && data.from !== myId) publishMyState();
            else if (data.type === "follow" && data.target === myId && socialStore.followers.indexOf(data.from) === -1) {
              socialStore.followers.push(data.from); saveSocialState(); refreshDashboardSocialUI();
              if (remotePlayers[data.from]) updatePlayerHeadBadge(remotePlayers[data.from], data.from);
              showToast((data.fromName || "Someone") + " followed you!");
            }
            return;
          }
          var pid = topic.replace(TOPIC_PREFIX + "players/", ""); if (!pid || pid === myId) return;
          if (data.offline) { removeRemotePlayer(pid); return; }
          var rp = remotePlayers[pid];
          if (!rp) {
            if (1 + Object.keys(remotePlayers).length >= MAX_MATCH_PLAYERS) return;
            var built = buildCharacterMesh(pid, data.name || "Friend", 0x2563eb, false); built.mesh.position.set(data.x, data.y, data.z);
            rp = { name: data.name || "Friend", mesh: built.mesh, badge: built.badge, targetPos: new THREE.Vector3(data.x, data.y, data.z), targetYaw: data.yaw || 0, audioEl: null, lastSeen: Date.now() };
            remotePlayers[pid] = rp; refreshPubgSquadUI(); showToast(rp.name + " joined match!");
          }
          rp.targetPos.set(data.x, data.y, data.z); rp.targetYaw = data.yaw || 0; rp.lastSeen = Date.now();
          if (myPeer && !myPeer.destroyed && outgoingAudioStream && !activeCalls[pid] && myId > pid) {
            try { var call = myPeer.call("v1000_" + familyRoomCode + "_" + pid, outgoingAudioStream); if (call) { activeCalls[pid] = call; call.on("stream", function(s) { attachVoiceStream(pid, s); }); } } catch (e) {}
          }
        });
      } catch (e) {}
    }
  }

  function publishMyState() {
    if (playMode !== "friends" || !mqttClient || !mqttClient.connected) return;
    mqttClient.publish(PLAYER_TOPIC, JSON.stringify({ name: socialStore.name, x: Number(playerPos.x.toFixed(2)), y: Number(getSurfaceHeight(playerPos.x, playerPos.z).toFixed(2)), z: Number(playerPos.z.toFixed(2)), yaw: Number((camYaw + Math.PI).toFixed(2)) }));
  }

  function copyMatchInvite() {
    var shareUrl = window.location.origin + window.location.pathname + "?family=" + encodeURIComponent(familyRoomCode);
    if (navigator.share) navigator.share({ title: "Join Namma Grama 3D (Max 1000 Players)", text: "Join live in 3D! Room: " + familyRoomCode, url: shareUrl }).catch(function() {});
    else if (navigator.clipboard) navigator.clipboard.writeText(shareUrl).then(function() { showToast("Invite Link Copied!"); });
  }
  document.getElementById("invite-quick-btn").addEventListener("click", copyMatchInvite);
  document.getElementById("settings-invite-btn").addEventListener("click", copyMatchInvite);
  document.getElementById("mic-btn").addEventListener("click", function() {
    if (!outgoingAudioStream) return; isMicMuted = !isMicMuted;
    outgoingAudioStream.getAudioTracks().forEach(function(tr) { tr.enabled = !isMicMuted; });
    document.getElementById("mic-btn").classList.toggle("active", !isMicMuted);
  });

  // 7. Movement, Swimming, Driving & 60FPS Loop
  var playerPos = new THREE.Vector3(0, getSurfaceHeight(0, 76) + 1.72, 76), playerVelY = 0, isGrounded = true, isSwimming = false;
  var nearestVehicle = null, nearestTeashop = null, nearestBox = null;
  var joyVec = { x: 0, y: 0 }, joyTouchId = null, lookTouchId = null, lastLook = { x: 0, y: 0 }, isMouseLooking = false, keys = {}, btnState = { sprint: false, gas: false, brake: false };
  var joyZone = document.getElementById("joystick-zone"), joyKnob = document.getElementById("joystick-knob"), maxRadius = 38;

  function updateJoystick(cx, cy) {
    var rect = joyZone.getBoundingClientRect(), dx = cx - (rect.left + rect.width * 0.5), dy = cy - (rect.top + rect.height * 0.5);
    var dist = Math.sqrt(dx * dx + dy * dy); if (dist > maxRadius) { dx = (dx / dist) * maxRadius; dy = (dy / dist) * maxRadius; }
    joyKnob.style.transform = "translate(" + dx + "px, " + dy + "px)"; joyVec.x = dx / maxRadius; joyVec.y = dy / maxRadius;
  }
  function resetJoystick() { joyKnob.style.transform = "translate(0px, 0px)"; joyVec.x = 0; joyVec.y = 0; joyTouchId = null; }

  joyZone.addEventListener("touchstart", function(e) { e.preventDefault(); e.stopPropagation(); joyTouchId = e.changedTouches[0].identifier; updateJoystick(e.changedTouches[0].clientX, e.changedTouches[0].clientY); }, { passive: false });
  webglHost.addEventListener("touchstart", function(e) {
    for (var i = 0; i < e.changedTouches.length; i++) { var t = e.changedTouches[i]; if (t.identifier !== joyTouchId && lookTouchId === null) { lookTouchId = t.identifier; lastLook.x = t.clientX; lastLook.y = t.clientY; } }
  }, { passive: true });
  window.addEventListener("touchmove", function(e) {
    for (var i = 0; i < e.changedTouches.length; i++) {
      var t = e.changedTouches[i];
      if (t.identifier === joyTouchId) updateJoystick(t.clientX, t.clientY);
      else if (t.identifier === lookTouchId) { camYaw -= (t.clientX - lastLook.x) * 0.0065; camPitch = Math.max(-1.15, Math.min(1.15, camPitch - (t.clientY - lastLook.y) * 0.005)); lastLook.x = t.clientX; lastLook.y = t.clientY; }
    }
  }, { passive: true });
  window.addEventListener("touchend", function(e) {
    for (var i = 0; i < e.changedTouches.length; i++) { if (e.changedTouches[i].identifier === joyTouchId) resetJoystick(); if (e.changedTouches[i].identifier === lookTouchId) lookTouchId = null; }
  }, { passive: true });

  var isMouseJoy = false;
  joyZone.addEventListener("mousedown", function(e) { e.stopPropagation(); isMouseJoy = true; updateJoystick(e.clientX, e.clientY); });
  webglHost.addEventListener("mousedown", function(e) { isMouseLooking = true; lastLook.x = e.clientX; lastLook.y = e.clientY; });
  window.addEventListener("mousemove", function(e) {
    if (isMouseJoy) updateJoystick(e.clientX, e.clientY);
    else if (isMouseLooking) { camYaw -= (e.clientX - lastLook.x) * 0.0045; camPitch = Math.max(-1.15, Math.min(1.15, camPitch - (e.clientY - lastLook.y) * 0.004)); lastLook.x = e.clientX; lastLook.y = e.clientY; }
  });
  window.addEventListener("mouseup", function() { if (isMouseJoy) { isMouseJoy = false; resetJoystick(); } isMouseLooking = false; });
  window.addEventListener("keydown", function(e) { keys[e.key.toLowerCase()] = true; });
  window.addEventListener("keyup", function(e) { keys[e.key.toLowerCase()] = false; });

  function bindHold(id, k, cb) {
    var el = document.getElementById(id); if (!el) return;
    function p(e) { e.preventDefault(); e.stopPropagation(); btnState[k] = true; if (cb) cb(); }
    function r(e) { e.preventDefault(); e.stopPropagation(); btnState[k] = false; }
    el.addEventListener("touchstart", p, { passive: false }); el.addEventListener("touchend", r, { passive: false });
    el.addEventListener("mousedown", p); el.addEventListener("mouseup", r); el.addEventListener("mouseleave", r);
  }
  bindHold("btn-sprint", "sprint");
  bindHold("btn-jump", "jump", function() { if (!activeVehicle && (isGrounded || isSwimming)) { playerVelY = isSwimming ? 5.5 : 7.8; isGrounded = false; } });
  bindHold("btn-gas", "gas"); bindHold("btn-brake", "brake");

  var driveBtn = document.getElementById("drive-btn"), passengerBtn = document.getElementById("passenger-btn"), exitCarBtn = document.getElementById("exit-car-btn"), teaBtn = document.getElementById("tea-btn"), openBoxBtn = document.getElementById("open-box-btn");
  function enterVehicleAs(veh, seatIdx) {
    if (!veh) return; activeVehicle = veh; mySeatIndex = seatIdx; if (seatIdx === 0) veh.driverId = myId; camYaw = veh.yaw; camPitch = -0.14;
    driveBtn.style.display = "none"; passengerBtn.style.display = "none"; exitCarBtn.style.display = "flex";
    document.getElementById("foot-controls").style.display = "none"; document.getElementById("driving-controls").style.display = seatIdx === 0 ? "flex" : "none";
  }
  function exitCurrentVehicle() {
    if (!activeVehicle) return; var veh = activeVehicle; if (mySeatIndex === 0) veh.driverId = null;
    var ex = veh.pos.x - Math.cos(veh.yaw) * 2.6, ez = veh.pos.z + Math.sin(veh.yaw) * 2.6;
    playerPos.set(ex, Math.max(0.55, getSurfaceHeight(ex, ez) + 1.72), ez); activeVehicle = null; mySeatIndex = -1; exitCarBtn.style.display = "none";
    document.getElementById("driving-controls").style.display = "none"; document.getElementById("foot-controls").style.display = "flex";
  }
  driveBtn.addEventListener("click", function() { if (nearestVehicle) enterVehicleAs(nearestVehicle, 0); });
  passengerBtn.addEventListener("click", function() { if (nearestVehicle) enterVehicleAs(nearestVehicle, 1); });
  exitCarBtn.addEventListener("click", exitCurrentVehicle);
  teaBtn.addEventListener("click", function() { showToast("Drinking Hot Masala Tea at Amrut Tulya Tea Shop!"); });
  openBoxBtn.addEventListener("click", function() { if (nearestBox) openSingleHiddenBoxDeal(nearestBox); });

  function resolveCollisions(pos) {
    var r = 0.65;
    for (var i = 0; i < colliders.length; i++) {
      var b = colliders[i], minX = b.minX - r, maxX = b.maxX + r, minZ = b.minZ - r, maxZ = b.maxZ + r;
      if (pos.x > minX && pos.x < maxX && pos.z > minZ && pos.z < maxZ) {
        var pL = pos.x - minX, pR = maxX - pos.x, pT = pos.z - minZ, pB = maxZ - pos.z, m = Math.min(pL, pR, pT, pB);
        if (m === pL) pos.x = minX; else if (m === pR) pos.x = maxX; else if (m === pT) pos.z = minZ; else pos.z = maxZ;
      }
    }
  }

  var radarCanvas = document.getElementById("radar-canvas"), rCtx = radarCanvas ? radarCanvas.getContext("2d") : null;
  function drawRadar() {
    if (!rCtx) return;
    rCtx.fillStyle = "#1a2e05"; rCtx.fillRect(0, 0, 160, 160);
    rCtx.save(); rCtx.translate(80, 80); rCtx.rotate(camYaw);
    var sc = 0.45;
    rCtx.fillStyle = "#0284c7"; rCtx.fillRect(-250, (-220 - playerPos.z) * sc - 5, 500, 10);
    for (var s = 0; s < screens.length; s++) {
      rCtx.fillStyle = screens[s].category === "news" ? "#ef4444" : (screens[s].category === "reels" ? "#a855f7" : "#fbbf24");
      rCtx.fillRect((screens[s].x - playerPos.x) * sc - 3, (screens[s].z - playerPos.z) * sc - 3, 6, 6);
    }
    for (var b = 0; b < aiBots.length; b++) {
      if (!aiBots[b].mesh.visible) continue;
      rCtx.fillStyle = "#c084fc"; rCtx.beginPath(); rCtx.arc((aiBots[b].mesh.position.x - playerPos.x) * sc, (aiBots[b].mesh.position.z - playerPos.z) * sc, 3.5, 0, Math.PI * 2); rCtx.fill();
    }
    Object.keys(remotePlayers).forEach(function(pid) {
      var rp = remotePlayers[pid]; rCtx.fillStyle = "#38bdf8"; rCtx.beginPath(); rCtx.arc((rp.mesh.position.x - playerPos.x) * sc, (rp.mesh.position.z - playerPos.z) * sc, 4.5, 0, Math.PI * 2); rCtx.fill();
    });
    rCtx.restore();
    rCtx.fillStyle = "#ffffff"; rCtx.beginPath(); rCtx.moveTo(80, 74); rCtx.lineTo(84, 85); rCtx.lineTo(80, 82); rCtx.lineTo(76, 85); rCtx.closePath(); rCtx.fill();
  }

  var clock = new THREE.Clock(), lastTime = 0, lastSync = 0, lastHudRefresh = 0;
  function animate() {
    requestAnimationFrame(animate);
    var t = clock.getElapsedTime(), dt = Math.min(t - lastTime, 0.05); lastTime = t;
    updateRealTimeWeather(t, dt);

    var planeAng = t * 0.085;
    airplaneGroup.position.set(Math.cos(planeAng) * 260, 85 + Math.sin(t * 0.4) * 4, Math.sin(planeAng) * 260);
    airplaneGroup.rotation.y = -planeAng; airplaneGroup.rotation.z = 0.14;

    for (var s = 0; s < screens.length; s++) if (!screens[s].paused) screens[s].elapsed += dt;
    if (ferrisWheelGroup) ferrisWheelGroup.rotation.z += 0.18 * dt;
    if (parkSwingPivot) parkSwingPivot.rotation.z = Math.sin(t * 2.4) * 0.42;

    if (activeVehicle) {
      var v = activeVehicle;
      if (mySeatIndex === 0) {
        var th = (btnState.gas || keys["w"] || keys["arrowup"]) ? 1 : 0, br = (btnState.brake || keys["s"] || keys["arrowdown"]) ? 1 : 0;
        var st = Math.max(-1, Math.min(1, -joyVec.x + (keys["a"] || keys["arrowleft"] ? 1 : 0) - (keys["d"] || keys["arrowright"] ? 1 : 0)));
        if (th > 0) v.speed += 28 * dt; else if (br > 0) v.speed -= 34 * dt; else { v.speed *= Math.pow(0.28, dt); if (Math.abs(v.speed) < 0.08) v.speed = 0; }
        v.speed = Math.max(-16, Math.min(42, v.speed)); v.steerAngle += (st * 0.5 - v.steerAngle) * 0.16;
        if (Math.abs(v.speed) > 0.2) {
          v.yaw += (v.speed / 42) * 2.1 * st * (v.speed >= 0 ? 1 : -1) * dt;
          if (lookTouchId === null && !isMouseLooking) { var yd = v.yaw - camYaw; while (yd > Math.PI) yd -= Math.PI * 2; while (yd < -Math.PI) yd += Math.PI * 2; camYaw += yd * 0.045; }
        }
        v.pos.x = Math.max(-485, Math.min(485, v.pos.x - Math.sin(v.yaw) * v.speed * dt));
        v.pos.z = Math.max(-485, Math.min(485, v.pos.z - Math.cos(v.yaw) * v.speed * dt));
        resolveCollisions(v.pos); v.pos.y += (Math.max(0.0, getSurfaceHeight(v.pos.x, v.pos.z)) - v.pos.y) * 0.28;
        v.mesh.position.copy(v.pos); v.mesh.rotation.y = v.yaw;
        for (var w = 0; w < v.wheels.length; w++) { v.wheels[w].spin.rotation.x -= (v.speed * dt) / 0.45; if (v.wheels[w].front) v.wheels[w].steer.rotation.y = v.steerAngle; }
      }
      playerPos.set(v.pos.x, v.pos.y + 1.6, v.pos.z);
      camera.position.lerp(new THREE.Vector3(v.pos.x + Math.sin(camYaw) * 7.6, v.pos.y + 2.9 - camPitch * 3.4, v.pos.z + Math.cos(camYaw) * 7.6), 0.16);
      camera.lookAt(v.pos.x, v.pos.y + 1.45, v.pos.z);
    } else {
      var mf = -joyVec.y + (keys["w"] || keys["arrowup"] ? 1 : 0) - (keys["s"] || keys["arrowdown"] ? 1 : 0);
      var mr = joyVec.x + (keys["d"] || keys["arrowright"] ? 1 : 0) - (keys["a"] || keys["arrowleft"] ? 1 : 0);
      var len = Math.sqrt(mf * mf + mr * mr); if (len > 1) { mf /= len; mr /= len; }
      var surfY = getSurfaceHeight(playerPos.x, playerPos.z); isSwimming = (surfY < -0.25);
      var speed = isSwimming ? 6.5 : ((btnState.sprint || keys["shift"]) ? 16.0 : 9.5);
      playerPos.x = Math.max(-485, Math.min(485, playerPos.x + (-Math.sin(camYaw) * mf + Math.cos(camYaw) * mr) * speed * dt));
      playerPos.z = Math.max(-485, Math.min(485, playerPos.z + (-Math.cos(camYaw) * mf - Math.sin(camYaw) * mr) * speed * dt));
      resolveCollisions(playerPos);
      var targetEyeY = isSwimming ? (0.48 + Math.sin(t * 4.5) * 0.08) : (getSurfaceHeight(playerPos.x, playerPos.z) + 1.72);
      if (!isGrounded && !isSwimming) {
        playerVelY -= 19.5 * dt; playerPos.y += playerVelY * dt;
        if (playerPos.y <= targetEyeY) { playerPos.y = targetEyeY; playerVelY = 0; isGrounded = true; }
      } else playerPos.y += (targetEyeY + ((!isSwimming && len > 0.05) ? Math.sin(t * 11.0) * 0.05 : 0) - playerPos.y) * 0.22;
      camera.position.copy(playerPos); camera.rotation.y = camYaw; camera.rotation.x = camPitch;
    }

    var nearestScr = null, minScrDist = 100.0;
    for (var si = 0; si < screens.length; si++) {
      var ds = Math.hypot(playerPos.x - screens[si].x, playerPos.z - screens[si].z);
      if (ds <= minScrDist) { minScrDist = ds; nearestScr = screens[si]; }
    }
    setNearestActiveScreen(nearestScr);

    var dShop = Math.hypot(playerPos.x - 20, playerPos.z - 95);
    if (nearestScr) {
      if (zoneStatusEl) zoneStatusEl.textContent = nearestScr.label + " (" + Math.round(minScrDist) + "m Sound)";
      if (nearestScr.iframe) sendYTCommand(nearestScr.iframe, "setVolume", [Math.max(20, Math.min(100, Math.round(20 + (1.0 - minScrDist / 100.0) * 80)))]);
    } else if (zoneStatusEl) zoneStatusEl.textContent = isSwimming ? "Swimming in Water!" : (dShop <= 12.0 ? "Inside Village SuperMart!" : "1000m Namma Grama — 15 Screens • Flute & Birds");

    if (dShop <= 12.0) { if (!shopAutoOpened) { shopAutoOpened = true; openShoppingStoreModal(); } } else shopAutoOpened = false;

    nearestVehicle = null;
    if (!activeVehicle) { var minVD = 6.5; vehicles.forEach(function(c) { var d = Math.hypot(playerPos.x - c.pos.x, playerPos.z - c.pos.z); if (d < minVD) { minVD = d; nearestVehicle = c; } }); }
    driveBtn.style.display = nearestVehicle ? "flex" : "none"; passengerBtn.style.display = nearestVehicle ? "flex" : "none";
    nearestTeashop = null; if (!activeVehicle) teashopSpots.forEach(function(ts) { if (Math.hypot(playerPos.x - ts.x, playerPos.z - ts.z) < 6.0) nearestTeashop = ts; });
    teaBtn.style.display = nearestTeashop ? "flex" : "none";

    nearestBox = null; var minBoxD = 3.8;
    for (var bi = 0; bi < hiddenBoxes.length; bi++) {
      var hb = hiddenBoxes[bi]; if (hb.cooldown > 0) { hb.cooldown -= dt; if (hb.cooldown <= 0) hb.group.visible = true; continue; }
      hb.group.rotation.y += 1.6 * dt; hb.group.position.y = hb.baseY + Math.sin(t * 3.0 + bi) * 0.14;
      var db = Math.hypot(playerPos.x - hb.x, playerPos.z - hb.z); if (db < minBoxD) { minBoxD = db; nearestBox = hb; }
    }
    openBoxBtn.style.display = nearestBox ? "block" : "none";

    for (var bt = 0; bt < aiBots.length; bt++) {
      var bot = aiBots[bt]; if (!bot.mesh.visible) continue;
      bot.timer += dt; if (bot.timer > 6.0) { bot.timer = 0; bot.yaw += (Math.random() - 0.5) * 2.2; }
      var bx = bot.mesh.position.x + Math.sin(bot.yaw) * bot.speed * dt, bz = bot.mesh.position.z + Math.cos(bot.yaw) * bot.speed * dt;
      if (Math.abs(bx) > 220 || Math.abs(bz) > 220) bot.yaw += Math.PI;
      else { bot.mesh.position.x = bx; bot.mesh.position.z = bz; resolveCollisions(bot.mesh.position); bot.mesh.position.y = Math.max(0.0, getSurfaceHeight(bot.mesh.position.x, bot.mesh.position.z)); bot.mesh.rotation.y = bot.yaw; }
    }
    for (var a = 0; a < roamingAnimals.length; a++) {
      var an = roamingAnimals[a]; an.mesh.position.x += Math.sin(an.mesh.rotation.y) * an.speed * dt; an.mesh.position.z += Math.cos(an.mesh.rotation.y) * an.speed * dt;
      if (Math.hypot(an.mesh.position.x, an.mesh.position.z) > 260) an.mesh.rotation.y += Math.PI * 0.7;
      an.mesh.position.y = Math.max(0.0, getSurfaceHeight(an.mesh.position.x, an.mesh.position.z));
    }
    for (var bi2 = 0; bi2 < birds.length; bi2++) {
      var bd = birds[bi2], bt2 = t * 0.35 + bd.phase;
      bd.group.position.set(bd.cx + Math.sin(bt2) * 28, bd.alt + Math.sin(bt2 * 2) * 1.2, bd.cz + Math.cos(bt2) * 28);
      bd.group.rotation.y = Math.atan2(Math.cos(bt2), -Math.sin(bt2));
      var fl = Math.sin(t * 7.5 + bd.phase) * 0.55; bd.lw.rotation.z = fl; bd.rw.rotation.z = -fl;
    }

    if (t - lastSync > 0.12) { lastSync = t; publishMyState(); }
    if (t - lastHudRefresh > 2.5) { lastHudRefresh = t; refreshPubgSquadUI(); }
    Object.keys(remotePlayers).forEach(function(pid) {
      var rp = remotePlayers[pid]; if (Date.now() - rp.lastSeen > 5000) { removeRemotePlayer(pid); return; }
      rp.mesh.position.lerp(rp.targetPos, 0.25); rp.mesh.rotation.y = rp.targetYaw;
      if (rp.audioEl) rp.audioEl.volume = Math.max(0, Math.min(1, 1.0 - (Math.hypot(playerPos.x - rp.mesh.position.x, playerPos.z - rp.mesh.position.z) - 4.0) / 22.0));
    });

    drawRadar();
    if (cssRenderer && !fsScreen) cssRenderer.render(scene, camera);
    renderer.render(scene, camera);
  }
  animate();

  window.addEventListener("resize", function() {
    camera.aspect = window.innerWidth / window.innerHeight; camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight); if (cssRenderer) cssRenderer.setSize(window.innerWidth, window.innerHeight);
  });
})();
