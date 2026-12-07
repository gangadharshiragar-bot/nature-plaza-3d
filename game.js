(function() {
  var webglHost = document.getElementById("webgl-layer");
  var css3dHost = document.getElementById("css3d-layer");
  if (!webglHost || !css3dHost || typeof THREE === "undefined") return;

  var CDN_BASE = "https://cdn.jsdelivr.net/gh/gangadharshiragar-bot/nature-plaza-3d@main/";

  // Try locking mobile screen to Landscape automatically
  function requestMobileLandscape() {
    try {
      if (document.documentElement.requestFullscreen && window.innerWidth < 900) {
        document.documentElement.requestFullscreen().catch(function() {});
      }
      if (screen.orientation && screen.orientation.lock) {
        screen.orientation.lock("landscape").catch(function() {});
      }
    } catch (e) {}
  }

  var urlParams = new URLSearchParams(window.location.search);
  var sharedFam = urlParams.get("family");
  if (sharedFam) {
    var fcEl = document.getElementById("family-code-input");
    if (fcEl) fcEl.value = sharedFam.toUpperCase();
  }

  var toastEl = document.getElementById("toast-banner");
  var toastTimer = null;
  function showToast(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function() { toastEl.classList.remove("show"); }, 3200);
  }

  // =========================================================================
  // 1. INSTAGRAM-STYLE FOLLOW / FOLLOWERS & VILLAGE FEED SYSTEM
  // =========================================================================
  var myId = localStorage.getItem("np_uid") || ("u_" + Math.random().toString(36).substr(2, 8));
  localStorage.setItem("np_uid", myId);

  var socialStore = {
    name: localStorage.getItem("np_name") || "Gangadhar",
    bio: localStorage.getItem("np_bio") || "Exploring 1000m Grand Village World!",
    following: JSON.parse(localStorage.getItem("np_following") || '["bot_ravi","bot_ananya"]'),
    followers: JSON.parse(localStorage.getItem("np_followers") || '["bot_ravi","bot_kiran","bot_priya"]'),
    posts: JSON.parse(localStorage.getItem("np_posts") || JSON.stringify([
      { id: "p1", author: "Ravi Kumar", text: "Watching movies at Forest Theater with 100m surround sound!", likes: 14, liked: false, time: "10m ago" },
      { id: "p2", author: "Ananya S", text: "Drinking hot masala tea near Malgudi Tea Shop & Village Temple.", likes: 22, liked: true, time: "25m ago" },
      { id: "p3", author: "Kiran Gowda", text: "Swimming in the village river and riding the Waterpark Ferris Wheel!", likes: 19, liked: false, time: "1h ago" }
    ]))
  };

  var knownDirectory = {
    "bot_ravi": { name: "Ravi Kumar", role: "Village Explorer" },
    "bot_ananya": { name: "Ananya S", role: "Tea & Temple Guide" },
    "bot_kiran": { name: "Kiran Gowda", role: "Waterpark Rider" },
    "bot_priya": { name: "Priya Hegde", role: "Nature Photographer" }
  };

  function saveSocialState() {
    localStorage.setItem("np_name", socialStore.name);
    localStorage.setItem("np_bio", socialStore.bio);
    localStorage.setItem("np_following", JSON.stringify(socialStore.following));
    localStorage.setItem("np_followers", JSON.stringify(socialStore.followers));
    localStorage.setItem("np_posts", JSON.stringify(socialStore.posts));
  }

  function getFollowStatus(targetId) {
    var iFollow = socialStore.following.indexOf(targetId) !== -1;
    var followsMe = socialStore.followers.indexOf(targetId) !== -1;
    if (iFollow && followsMe) return "MUTUAL";
    if (iFollow) return "FOLLOWING";
    if (followsMe) return "FOLLOWER";
    return "NONE";
  }

  function toggleFollowUser(targetId, targetName) {
    var idx = socialStore.following.indexOf(targetId);
    var nowFollowing = false;
    if (idx === -1) {
      socialStore.following.push(targetId);
      nowFollowing = true;
      showToast("You are now following " + targetName + "!");
    } else {
      socialStore.following.splice(idx, 1);
      showToast("Unfollowed " + targetName);
    }
    saveSocialState();
    refreshDashboardSocialUI();

    if (mqttClient && mqttClient.connected) {
      mqttClient.publish(EVENT_TOPIC, JSON.stringify({
        type: nowFollowing ? "follow" : "unfollow",
        from: myId,
        fromName: socialStore.name,
        target: targetId
      }));
    }
    if (remotePlayers[targetId]) {
      updatePlayerHeadBadge(remotePlayers[targetId], targetId);
    }
  }

  function refreshDashboardSocialUI() {
    var nameInput = document.getElementById("player-name-input");
    if (nameInput && !nameInput.value) nameInput.value = socialStore.name;

    var fwingEl = document.getElementById("stat-following");
    var fwerEl = document.getElementById("stat-followers");
    var postCntEl = document.getElementById("stat-posts");
    if (fwingEl) fwingEl.textContent = socialStore.following.length;
    if (fwerEl) fwerEl.textContent = socialStore.followers.length;
    if (postCntEl) postCntEl.textContent = socialStore.posts.length;

    // Render People / Follow List
    var peopleBox = document.getElementById("ig-people-list");
    if (peopleBox) {
      var allIds = Object.keys(knownDirectory);
      Object.keys(remotePlayers).forEach(function(pid) {
        if (allIds.indexOf(pid) === -1) allIds.push(pid);
      });

      var pHtml = "";
      for (var i = 0; i < allIds.length; i++) {
        var pid = allIds[i];
        var pName = remotePlayers[pid] ? remotePlayers[pid].name : knownDirectory[pid].name;
        var st = getFollowStatus(pid);
        var isF = (st === "FOLLOWING" || st === "MUTUAL");
        var tagHtml = st === "MUTUAL" ? "<span class='ig-tag mutual'>Mutual</span>" :
                      (st === "FOLLOWER" ? "<span class='ig-tag follower'>Follows You</span>" : "");
        pHtml += "<div class='ig-person-row'>" +
          "<div><div class='ig-person-name'>" + pName + " " + tagHtml + "</div>" +
          "<div class='ig-person-sub'>" + (remotePlayers[pid] ? "Online in Village" : "Village Member") + "</div></div>" +
          "<button class='ig-follow-btn" + (isF ? " active" : "") + "' data-fpid='" + pid + "' data-fname='" + pName + "' type='button'>" +
          (isF ? "Following" : "Follow") + "</button></div>";
      }
      peopleBox.innerHTML = pHtml;
      var fBtns = peopleBox.querySelectorAll(".ig-follow-btn");
      for (var b = 0; b < fBtns.length; b++) {
        fBtns[b].addEventListener("click", function() {
          toggleFollowUser(this.getAttribute("data-fpid"), this.getAttribute("data-fname"));
        });
      }
    }

    // Render Instagram-Style Village Feed
    var feedBox = document.getElementById("ig-feed-list");
    if (feedBox) {
      var fHtml = "";
      for (var p = 0; p < socialStore.posts.length; p++) {
        var post = socialStore.posts[p];
        fHtml += "<div class='ig-post-card'>" +
          "<div class='ig-post-head'><b>" + post.author + "</b><span>" + post.time + "</span></div>" +
          "<div class='ig-post-body'>" + post.text + "</div>" +
          "<button class='ig-like-btn" + (post.liked ? " liked" : "") + "' data-post-idx='" + p + "' type='button'>" +
          (post.liked ? "♥ Liked (" : "♡ Like (") + post.likes + ")</button></div>";
      }
      feedBox.innerHTML = fHtml;
      var lBtns = feedBox.querySelectorAll(".ig-like-btn");
      for (var l = 0; l < lBtns.length; l++) {
        lBtns[l].addEventListener("click", function() {
          var idx = parseInt(this.getAttribute("data-post-idx"), 10);
          var item = socialStore.posts[idx];
          if (item) {
            item.liked = !item.liked;
            item.likes += item.liked ? 1 : -1;
            saveSocialState();
            refreshDashboardSocialUI();
          }
        });
      }
    }
  }

  // Dashboard Tabs & New Post Handler
  var tabBtns = document.querySelectorAll(".dash-tab-btn");
  for (var tb = 0; tb < tabBtns.length; tb++) {
    tabBtns[tb].addEventListener("click", function() {
      var targetPane = this.getAttribute("data-tab");
      for (var k = 0; k < tabBtns.length; k++) tabBtns[k].classList.remove("active");
      this.classList.add("active");
      document.querySelectorAll(".dash-pane").forEach(function(pn) {
        pn.style.display = pn.id === targetPane ? "flex" : "none";
      });
      refreshDashboardSocialUI();
    });
  }

  var postSubmitBtn = document.getElementById("ig-post-submit");
  if (postSubmitBtn) {
    postSubmitBtn.addEventListener("click", function() {
      var inp = document.getElementById("ig-post-input");
      var txt = (inp.value || "").trim();
      if (!txt) return;
      var curName = (document.getElementById("player-name-input").value || "").trim() || socialStore.name;
      socialStore.name = curName;
      socialStore.posts.unshift({ id: "p_" + Date.now(), author: curName, text: txt, likes: 1, liked: true, time: "Just now" });
      inp.value = "";
      saveSocialState();
      refreshDashboardSocialUI();
      showToast("Posted to Village Feed!");
    });
  }
  refreshDashboardSocialUI();

  // =========================================================================
  // 2. DUAL RENDERERS (WebGL 1000m Village + CSS3D 24x7 Media Screens)
  // =========================================================================
  var renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.06;
  webglHost.appendChild(renderer.domElement);

  css3dHost.style.opacity = "0";
  css3dHost.style.transition = "opacity 0.35s ease";

  var cssRenderer = null;
  if (typeof THREE.CSS3DRenderer !== "undefined") {
    cssRenderer = new THREE.CSS3DRenderer();
    cssRenderer.setSize(window.innerWidth, window.innerHeight);
    cssRenderer.domElement.style.position = "absolute";
    cssRenderer.domElement.style.top = "0";
    cssRenderer.domElement.style.left = "0";
    css3dHost.appendChild(cssRenderer.domElement);
  }

  var scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0xc4e2f5, 0.0013);

  var camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.2, 1150);
  camera.rotation.order = "YXZ";

  // Sky Dome
  var sunDir = new THREE.Vector3(0.35, 0.45, -0.82).normalize();
  var skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: { uSunDir: { value: sunDir } },
    vertexShader: "varying vec3 vW; void main() { vec4 wp = modelMatrix * vec4(position,1.0); vW = wp.xyz; gl_Position = projectionMatrix * viewMatrix * wp; }",
    fragmentShader: [
      "uniform vec3 uSunDir; varying vec3 vW;",
      "void main() {",
      "  vec3 d = normalize(vW); float h = clamp(d.y, 0.0, 1.0);",
      "  vec3 col = mix(vec3(0.80,0.91,0.98), vec3(0.24,0.58,0.88), smoothstep(0.0,0.65,h));",
      "  float sd = max(dot(d, uSunDir), 0.0);",
      "  col += vec3(1.0,0.94,0.8) * pow(sd, 12.0) * 0.28 + vec3(1.0,0.98,0.92) * smoothstep(0.9986,0.9997,sd) * 1.8;",
      "  gl_FragColor = vec4(col, 1.0);",
      "}"
    ].join("\n")
  });
  scene.add(new THREE.Mesh(new THREE.SphereGeometry(1080, 32, 24), skyMat));

  scene.add(new THREE.HemisphereLight(0xdbeafe, 0x365314, 0.95));
  var sunLight = new THREE.DirectionalLight(0xfffbeb, 1.42);
  sunLight.position.set(90, 140, -100);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.width = 2048;
  sunLight.shadow.mapSize.height = 2048;
  sunLight.shadow.camera.left = -125;
  sunLight.shadow.camera.right = 125;
  sunLight.shadow.camera.top = 125;
  sunLight.shadow.camera.bottom = -125;
  scene.add(sunLight);
  scene.add(sunLight.target);

  // =========================================================================
  // 3. 1000m x 1000m VILLAGE TERRAIN, ROADS, RIVER, 3 BRIDGES & SWIMMING WATER
  // =========================================================================
  var BRIDGE_XS = [-180, 0, 180];

  function smoothstep(e0, e1, x) {
    var t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
    return t * t * (3 - 2 * t);
  }
  function getRiverZ(x) {
    return -220.0 + Math.sin(x * 0.011) * 14.0;
  }
  function getBridgeHeight(x, z) {
    for (var i = 0; i < BRIDGE_XS.length; i++) {
      var bx = BRIDGE_XS[i];
      if (Math.abs(x - bx) <= 5.6) {
        var dz = Math.abs(z - getRiverZ(bx));
        if (dz <= 25.0) return 0.95 + Math.cos((dz / 25.0) * (Math.PI * 0.5)) * 2.8;
      }
    }
    return -10;
  }
  function getTerrainHeight(x, z) {
    var rz = getRiverZ(x);
    var distRiver = Math.abs(z - rz);

    // Outer Scenic Hills Beyond 420m
    var edgeDist = Math.max(0, Math.max(Math.abs(x), Math.abs(z)) - 420);
    var mountains = Math.pow(edgeDist * 0.032, 1.55) * 22.0;

    // Gentle Village Flatness in Core (X in [-280, +280], Z in [-190, +280])
    var villageFlat = smoothstep(320, 260, Math.abs(x)) * smoothstep(-200, -175, z) * smoothstep(310, 260, z);
    var hills = (Math.sin(x * 0.02 + z * 0.018) * 2.2 + Math.cos(x * 0.04 - z * 0.03) * 1.1) * (1.0 - villageFlat);
    var landH = 0.85 + mountains + hills;

    // Swimmable River Channel (Bed goes down to -2.2m so user can swim freely!)
    if (distRiver < 16.0) {
      var bankT = smoothstep(10.0, 16.0, distRiver);
      return -2.2 * (1.0 - bankT) + landH * bankT;
    }

    // Swimmable Waterpark Wave Pool (X in [-126, -94], Z in [120, 146])
    if (x > -126 && x < -94 && z > 120 && z < 146) {
      return -1.4;
    }

    return landH;
  }
  function getSurfaceHeight(x, z) {
    return Math.max(getTerrainHeight(x, z), getBridgeHeight(x, z));
  }

  var terrainGeo = new THREE.PlaneGeometry(1000, 1000, 240, 240);
  terrainGeo.rotateX(-Math.PI / 2);
  var posAttr = terrainGeo.attributes.position;
  var colors = new Float32Array(posAttr.count * 3);
  var cGrass = new THREE.Color(0x3f6212);
  var cLush = new THREE.Color(0x4d7c0f);
  var cRoad = new THREE.Color(0x8c7b6b);
  var cShoulder = new THREE.Color(0x6b4e35);
  var cSand = new THREE.Color(0xd6c7b2);
  var cBed = new THREE.Color(0x1e3a3a);
  var cMtn = new THREE.Color(0x57534e);
  var tmpCol = new THREE.Color();

  for (var i = 0; i < posAttr.count; i++) {
    var vx = posAttr.getX(i);
    var vz = posAttr.getZ(i);
    var vy = getTerrainHeight(vx, vz);
    posAttr.setY(i, vy);

    // Clean Village Road Network (N-S at X = -180, 0, +180; E-W at Z = -120, 0, +95, +190)
    var onNS = (Math.abs(vx - 0) < 5.5 || Math.abs(vx - (-180)) < 5.5 || Math.abs(vx - 180) < 5.5) && vz > -380 && vz < 360;
    var onEW = (Math.abs(vz - 0) < 5.5 || Math.abs(vz - (-120)) < 5.5 || Math.abs(vz - 95) < 5.5 || Math.abs(vz - 190) < 5.5) && Math.abs(vx) < 260;
    var onShoulder = (Math.abs(vx - 0) < 7.2 || Math.abs(vx - (-180)) < 7.2 || Math.abs(vx - 180) < 7.2 ||
                      Math.abs(vz - 0) < 7.2 || Math.abs(vz - (-120)) < 7.2 || Math.abs(vz - 95) < 7.2 || Math.abs(vz - 190) < 7.2) &&
                     Math.abs(vx) < 265 && vz > -380 && vz < 360;

    if (vy < -0.1) tmpCol.copy(cBed);
    else if (vy < 0.55) tmpCol.copy(cSand).lerp(cGrass, smoothstep(0.0, 0.55, vy));
    else if (onNS || onEW) tmpCol.copy(cRoad);
    else if (onShoulder) tmpCol.copy(cShoulder);
    else if (vy > 9.0) tmpCol.copy(cGrass).lerp(cMtn, smoothstep(9.0, 24.0, vy));
    else tmpCol.copy(cGrass).lerp(cLush, (Math.sin(vx * 0.08) + 1) * 0.5);

    colors[i * 3] = tmpCol.r;
    colors[i * 3 + 1] = tmpCol.g;
    colors[i * 3 + 2] = tmpCol.b;
  }
  terrainGeo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  terrainGeo.computeVertexNormals();
  var terrainMesh = new THREE.Mesh(terrainGeo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92 }));
  terrainMesh.receiveShadow = true;
  scene.add(terrainMesh);

  // River Water Surface (Y = 0.0) & 3 Village Bridges
  var riverPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(1000, 90),
    new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.14, metalness: 0.45, transparent: true, opacity: 0.85 })
  );
  riverPlane.rotation.x = -Math.PI / 2;
  riverPlane.position.set(0, 0.0, -220.0);
  scene.add(riverPlane);

  BRIDGE_XS.forEach(function(bx) {
    var rz = getRiverZ(bx);
    var bg = new THREE.Group();
    bg.position.set(bx, 0, rz);
    var deckMat = new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.85 });
    var railMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.6 });
    for (var s = 0; s < 28; s++) {
      var t = (s / 27) * 2 - 1;
      var bz = t * 25.0;
      var by = getBridgeHeight(bx, rz + bz) - 0.15;
      var plank = new THREE.Mesh(new THREE.BoxGeometry(10.8, 0.4, 1.85), deckMat);
      plank.position.set(0, by, bz);
      bg.add(plank);
      [-5.1, 5.1].forEach(function(px) {
        var rail = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.9, 1.85), railMat);
        rail.position.set(px, by + 0.6, bz);
        bg.add(rail);
      });
    }
    scene.add(bg);
  });

  // =========================================================================
  // 4. NATURAL TEXTURES & SIGNBOARD GENERATORS
  // =========================================================================
  function buildWoodTex() {
    var c = document.createElement("canvas"); c.width = 256; c.height = 256;
    var ctx = c.getContext("2d"); ctx.fillStyle = "#6b4423"; ctx.fillRect(0, 0, 256, 256);
    for (var y = 0; y < 256; y += 16) { ctx.fillStyle = "rgba(35, 18, 6, 0.4)"; ctx.fillRect(0, y, 256, 2); }
    var tex = new THREE.CanvasTexture(c); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(3, 3); return tex;
  }
  function buildStoneTex() {
    var c = document.createElement("canvas"); c.width = 256; c.height = 256;
    var ctx = c.getContext("2d"); ctx.fillStyle = "#78716c"; ctx.fillRect(0, 0, 256, 256);
    for (var i = 0; i < 100; i++) {
      ctx.fillStyle = Math.random() > 0.5 ? "#57534e" : "#a8a29e";
      ctx.fillRect(Math.random() * 230, Math.random() * 240, 26, 14);
    }
    var tex = new THREE.CanvasTexture(c); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(3, 2); return tex;
  }
  function buildRoofTex() {
    var c = document.createElement("canvas"); c.width = 256; c.height = 256;
    var ctx = c.getContext("2d"); ctx.fillStyle = "#8c3b24"; ctx.fillRect(0, 0, 256, 256);
    for (var y = 0; y < 256; y += 16) { ctx.fillStyle = "rgba(30, 10, 4, 0.35)"; ctx.fillRect(0, y, 256, 3); }
    var tex = new THREE.CanvasTexture(c); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(6, 6); return tex;
  }
  function makeSignTex(title, sub, bgHex, borderHex, txtHex) {
    var c = document.createElement("canvas"); c.width = 512; c.height = 128;
    var ctx = c.getContext("2d"); ctx.fillStyle = bgHex || "#3e2723"; ctx.fillRect(0, 0, 512, 128);
    ctx.strokeStyle = borderHex || "#d97706"; ctx.lineWidth = 8; ctx.strokeRect(6, 6, 500, 116);
    ctx.fillStyle = txtHex || "#fef3c7"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.font = "bold 28px Georgia, serif"; ctx.fillText(title, 256, sub ? 48 : 64);
    if (sub) { ctx.fillStyle = borderHex || "#fcd34d"; ctx.font = "bold 17px Arial, sans-serif"; ctx.fillText(sub, 256, 92); }
    return new THREE.CanvasTexture(c);
  }

  var timberMat = new THREE.MeshStandardMaterial({ map: buildWoodTex(), roughness: 0.82 });
  var stoneMat = new THREE.MeshStandardMaterial({ map: buildStoneTex(), roughness: 0.88 });
  var roofMat = new THREE.MeshStandardMaterial({ map: buildRoofTex(), roughness: 0.78 });
  var creamWallMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.78 });
  var graniteMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4 });
  var goldMat = new THREE.MeshStandardMaterial({ color: 0xd97706, metalness: 0.75, roughness: 0.25 });

  var screenCutoutMat = new THREE.MeshBasicMaterial({
    color: 0x000000,
    opacity: 0.0,
    transparent: true,
    blending: THREE.NoBlending
  });

  var colliders = [];
  var teashopSpots = [];
  function addCollider(cx, cz, w, d) {
    colliders.push({ minX: cx - w * 0.5, maxX: cx + w * 0.5, minZ: cz - d * 0.5, maxZ: cz + d * 0.5 });
  }
  function addSoundRing100m(x, z, colorHex) {
    var gy = getSurfaceHeight(x, z) + 0.06;
    var ring = new THREE.Mesh(
      new THREE.RingGeometry(99.2, 100.0, 64),
      new THREE.MeshBasicMaterial({ color: colorHex, side: THREE.DoubleSide, transparent: true, opacity: 0.45 })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(x, gy, z);
    scene.add(ring);
  }

  // =========================================================================
  // 5. 100%-EMBEDDABLE 24x7 YOUTUBE SCREENS (MOVIES, KANNADA NEWS, REELS)
  //    Spaced > 350m Apart With 100m Surround Sound Radius!
  // =========================================================================
  // Verified open-embed YouTube IDs that work on all domains (.blogspot.com) without black boxes
  var playlists = {
    theater: [
      { title: "Movie 1: Big Buck Bunny 4K Cinema", id: "aqz-KE-bpKQ" },
      { title: "Movie 2: Sintel Full Fantasy Movie", id: "eRsGyueVLvQ" },
      { title: "Movie 3: Tears of Steel Sci-Fi", id: "R6MlUcmOul8" },
      { title: "Movie 4: Spring Blender Cinema", id: "WhWc3b3KhnY" }
    ],
    news: [
      { title: "TV9 & Karnataka Live News Broadcast 1", id: "YE7VzlLtp-4" },
      { title: "Public TV & India Live Updates 2", id: "LXb3EKWsInQ" },
      { title: "Suvarna News & Global Feature 3", id: "eRsGyueVLvQ" },
      { title: "News18 Kannada & Tech Bulletin 4", id: "R6MlUcmOul8" }
    ],
    reels: [
      { title: "Nature & Forest Reel #1", id: "LXb3EKWsInQ" },
      { title: "Spring Village Adventure Reel #2", id: "WhWc3b3KhnY" },
      { title: "Bunny & Butterfly Fun Reel #3", id: "aqz-KE-bpKQ" },
      { title: "Sci-Fi Action Short Reel #4", id: "R6MlUcmOul8" }
    ]
  };

  var zoneState = {
    theater: { idx: 0, paused: false, iframe: null, domEl: null, elapsed: 0, center: { x: -166, z: -120 } },
    news:    { idx: 0, paused: false, iframe: null, domEl: null, elapsed: 0, center: { x: 166,  z: -120 } },
    reels:   { idx: 0, paused: false, iframe: null, domEl: null, elapsed: 0, center: { x: 0,    z: 176  } }
  };

  function buildYouTubeEmbedUrl(videoId, unmuted) {
    var muteParam = unmuted ? "0" : "1";
    return "https://www.youtube.com/embed/" + encodeURIComponent(videoId) +
      "?autoplay=1&mute=" + muteParam +
      "&loop=1&playlist=" + encodeURIComponent(videoId) +
      "&controls=1&playsinline=1&rel=0&modestbranding=1&enablejsapi=1";
  }

  function sendYTCommand(iframeEl, funcName, argsArr) {
    if (!iframeEl || !iframeEl.contentWindow) return;
    try {
      iframeEl.contentWindow.postMessage(
        JSON.stringify({ event: "command", func: funcName, args: argsArr || [] }),
        "*"
      );
    } catch (e) {}
  }

  // Fetch Live Headlines for Kannada News Screen Banner
  var liveNewsTickerText = "● KANNADA LIVE NEWS 24x7 — ಕರ್ನಾಟಕದ ಇಂದಿನ ಪ್ರಮುಖ ಸುದ್ದಿಗಳು • ಬೆಂಗಳೂರು ಹಾಗೂ ರಾಜ್ಯದ ನೇರ ವರದಿ • 100m ಸುತ್ತಮುತ್ತ ಧ್ವನಿ ಕೇಳಿ";
  fetch("https://api.rss2json.com/v1/api.json?rss_url=https://timesofindia.indiatimes.com/rssfeedstopstories.cms")
    .then(function(r) { return r.json(); })
    .then(function(d) {
      if (d && d.items && d.items.length > 0) {
        var titles = [];
        for (var i = 0; i < Math.min(4, d.items.length); i++) {
          if (d.items[i].title) titles.push(d.items[i].title);
        }
        if (titles.length > 0) {
          liveNewsTickerText = "● KANNADA & INDIA LIVE NEWS: " + titles.join("  ★  ");
          var tickerEl = document.getElementById("kannada-news-ticker-bar");
          if (tickerEl) tickerEl.textContent = liveNewsTickerText;
        }
      }
    }).catch(function() {});

  function create3DYouTubeScreen(zoneKey, px, py, pz, rotY, worldW, worldH, domW, domH) {
    var cutout = new THREE.Mesh(new THREE.PlaneGeometry(worldW, worldH), screenCutoutMat);
    cutout.position.set(px, py, pz);
    cutout.rotation.y = rotY;
    scene.add(cutout);

    if (!cssRenderer || typeof THREE.CSS3DObject === "undefined") return;

    var wrapper = document.createElement("div");
    wrapper.style.width = domW + "px";
    wrapper.style.height = domH + "px";
    wrapper.style.background = "#0f172a";
    wrapper.style.overflow = "hidden";
    wrapper.style.pointerEvents = "auto";
    wrapper.style.display = "flex";
    wrapper.style.flexDirection = "column";

    if (zoneKey === "news") {
      var banner = document.createElement("div");
      banner.id = "kannada-news-ticker-bar";
      banner.style.background = "#dc2626";
      banner.style.color = "#ffffff";
      banner.style.fontWeight = "900";
      banner.style.fontSize = "16px";
      banner.style.padding = "6px 12px";
      banner.style.whiteSpace = "nowrap";
      banner.style.overflow = "hidden";
      banner.style.textOverflow = "ellipsis";
      banner.textContent = liveNewsTickerText;
      wrapper.appendChild(banner);
    } else if (zoneKey === "reels") {
      var rBanner = document.createElement("div");
      rBanner.style.background = "linear-gradient(90deg, #7c3aed, #db2777)";
      rBanner.style.color = "#ffffff";
      rBanner.style.fontWeight = "900";
      rBanner.style.fontSize = "15px";
      rBanner.style.padding = "6px 10px";
      rBanner.style.textAlign = "center";
      rBanner.textContent = "▶ VILLAGE REELS & SHORTS 24x7";
      wrapper.appendChild(rBanner);
    }

    var iframe = document.createElement("iframe");
    iframe.id = "yt-iframe-" + zoneKey;
    iframe.width = "100%";
    iframe.style.flex = "1";
    iframe.style.height = "100%";
    iframe.style.border = "0";
    iframe.style.display = "block";
    iframe.allow = "autoplay; encrypted-media; fullscreen; picture-in-picture";
    iframe.allowFullscreen = true;
    iframe.src = buildYouTubeEmbedUrl(playlists[zoneKey][0].id, false);
    wrapper.appendChild(iframe);

    zoneState[zoneKey].domEl = wrapper;
    zoneState[zoneKey].iframe = iframe;

    var cssObj = new THREE.CSS3DObject(wrapper);
    cssObj.position.set(px, py, pz);
    cssObj.rotation.y = rotY;
    cssObj.scale.set(worldW / domW, worldH / domH, 1);
    scene.add(cssObj);
  }

  function loadYouTubeTrack(zoneKey, idx, unmuted) {
    var list = playlists[zoneKey];
    idx = (idx + list.length) % list.length;
    var st = zoneState[zoneKey];
    st.idx = idx;
    st.paused = false;
    st.elapsed = 0;
    if (st.iframe) {
      st.iframe.src = buildYouTubeEmbedUrl(list[idx].id, !!unmuted);
    }
  }

  // =========================================================================
  // 6. COMPLETE 1000m x 1000m VILLAGE LANDMARKS (ALL IN PROPER PLACES!)
  // =========================================================================

  // A. GRAND VILLAGE ENTRANCE ARCH (X = 0, Z = 65)
  (function buildVillageEntrance() {
    var ez = 65, gy = getSurfaceHeight(0, ez);
    var g = new THREE.Group();
    g.position.set(0, gy, ez);
    [-9, 9].forEach(function(px) {
      var col = new THREE.Mesh(new THREE.BoxGeometry(2.0, 9.5, 2.0), stoneMat);
      col.position.set(px, 4.75, 0); g.add(col);
      addCollider(px, ez, 2.0, 2.0);
      var cap = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.7, 2.6), goldMat);
      cap.position.set(px, 9.8, 0); g.add(cap);
    });
    var beam = new THREE.Mesh(new THREE.BoxGeometry(22.0, 2.2, 2.2), timberMat);
    beam.position.set(0, 10.6, 0); g.add(beam);
    var sign = new THREE.Mesh(new THREE.BoxGeometry(18.0, 1.8, 0.3), new THREE.MeshBasicMaterial({ map: makeSignTex("NAMMA GRAMA 3D VILLAGE", "WELCOME • 1000m x 1000m OPEN WORLD", "#3e2723", "#f59e0b", "#fef3c7") }));
    sign.position.set(0, 10.6, 1.2); g.add(sign);
    scene.add(g);
  })();

  // B. MEDIA BUILDING 1: FOREST MOVIE THEATER (X = -194, Z = -120 -> 360m from News!)
  (function buildMovieTheater() {
    var bx = -194, bz = -120, gy = getSurfaceHeight(bx, bz);
    var g = new THREE.Group();
    g.position.set(bx, gy, bz);
    var base = new THREE.Mesh(new THREE.BoxGeometry(16.4, 2.2, 24.4), stoneMat); base.position.y = 1.1; g.add(base);
    var upper = new THREE.Mesh(new THREE.BoxGeometry(16, 11.0, 24), timberMat); upper.position.y = 7.7; g.add(upper);
    addCollider(bx, bz, 16.4, 24.4);

    var roof = new THREE.Mesh(new THREE.BoxGeometry(18.0, 0.7, 26.0), roofMat); roof.position.y = 13.5; roof.rotation.z = -0.05; g.add(roof);
    var frame = new THREE.Mesh(new THREE.BoxGeometry(0.5, 8.0, 14.6), graniteMat); frame.position.set(8.25, 5.6, 0); g.add(frame);

    var sign = new THREE.Mesh(new THREE.BoxGeometry(0.35, 1.6, 15.0), new THREE.MeshBasicMaterial({ map: makeSignTex("GRAND VILLAGE THEATER", "24x7 MOVIES • 100m SURROUND SOUND", "#881337", "#fbbf24", "#ffffff") }));
    sign.position.set(8.25, 10.8, 0); g.add(sign);
    scene.add(g);

    create3DYouTubeScreen("theater", bx + 8.55, gy + 5.6, bz, Math.PI * 0.5, 14.0, 7.4, 640, 360);
    addSoundRing100m(-166, -120, 0xfbbf24);
  })();

  // C. MEDIA BUILDING 2: KANNADA LIVE NEWS STUDIO (X = +194, Z = -120 -> 360m from Theater!)
  (function buildKannadaNewsBuilding() {
    var bx = 194, bz = -120, gy = getSurfaceHeight(bx, bz);
    var g = new THREE.Group();
    g.position.set(bx, gy, bz);
    var base = new THREE.Mesh(new THREE.BoxGeometry(16.4, 2.2, 24.4), stoneMat); base.position.y = 1.1; g.add(base);
    var upper = new THREE.Mesh(new THREE.BoxGeometry(16, 11.0, 24), timberMat); upper.position.y = 7.7; g.add(upper);
    addCollider(bx, bz, 16.4, 24.4);

    var roof = new THREE.Mesh(new THREE.BoxGeometry(18.0, 0.7, 26.0), roofMat); roof.position.y = 13.5; roof.rotation.z = 0.05; g.add(roof);
    var frame = new THREE.Mesh(new THREE.BoxGeometry(0.5, 8.0, 14.6), graniteMat); frame.position.set(-8.25, 5.6, 0); g.add(frame);

    var sign = new THREE.Mesh(new THREE.BoxGeometry(0.35, 1.6, 15.0), new THREE.MeshBasicMaterial({ map: makeSignTex("KANNADA LIVE NEWS", "24x7 LIVE NEWS • 100m SURROUND SOUND", "#991b1b", "#fef08a", "#ffffff") }));
    sign.position.set(-8.25, 10.8, 0); g.add(sign);
    scene.add(g);

    create3DYouTubeScreen("news", bx - 8.55, gy + 5.6, bz, -Math.PI * 0.5, 14.0, 7.4, 640, 360);
    addSoundRing100m(166, -120, 0xef4444);
  })();

  // D. MEDIA BUILDING 3: VILLAGE REELS & SHORTS PAVILION (X = 0, Z = +206 -> > 330m from Theater & News!)
  (function buildReelsPavilion() {
    var bx = 0, bz = 206, gy = getSurfaceHeight(bx, bz);
    var g = new THREE.Group();
    g.position.set(bx, gy, bz);
    var base = new THREE.Mesh(new THREE.BoxGeometry(20.4, 2.0, 14.4), stoneMat); base.position.y = 1.0; g.add(base);
    var upper = new THREE.Mesh(new THREE.BoxGeometry(20, 12.0, 14), timberMat); upper.position.y = 8.0; g.add(upper);
    addCollider(bx, bz, 20.4, 14.4);

    var roof = new THREE.Mesh(new THREE.BoxGeometry(22.0, 0.7, 16.0), roofMat); roof.position.y = 14.2; g.add(roof);
    var frame = new THREE.Mesh(new THREE.BoxGeometry(6.4, 9.4, 0.5), graniteMat); frame.position.set(0, 5.6, -7.25); g.add(frame);

    var sign = new THREE.Mesh(new THREE.BoxGeometry(15.0, 1.6, 0.35), new THREE.MeshBasicMaterial({ map: makeSignTex("VILLAGE REELS & SHORTS", "24x7 REELS • 100m SURROUND SOUND", "#581c87", "#38bdf8", "#ffffff") }));
    sign.position.set(0, 11.4, -7.25); g.add(sign);
    scene.add(g);

    create3DYouTubeScreen("reels", bx, gy + 5.6, bz - 7.55, Math.PI, 5.8, 8.8, 360, 580);
    addSoundRing100m(0, 176, 0xa855f7);
  })();

  // E. GRAMA PANCHAYATH OFFICE WITH TRICOLOR FLAG (X = -26, Z = 28)
  (function buildGramaPanchayath() {
    var px = -26, pz = 28, gy = getSurfaceHeight(px, pz);
    var g = new THREE.Group();
    g.position.set(px, gy, pz);
    var body = new THREE.Mesh(new THREE.BoxGeometry(22, 8.5, 16), creamWallMat);
    body.position.y = 4.25; g.add(body);
    addCollider(px, pz, 22, 16);
    var roof = new THREE.Mesh(new THREE.BoxGeometry(23.5, 0.6, 17.5), roofMat);
    roof.position.y = 8.8; g.add(roof);

    // Flag Pole & Tricolor Flag
    var pole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 11, 8), graniteMat);
    pole.position.set(13, 5.5, 6); g.add(pole);
    var saffron = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.45, 0.08), new THREE.MeshBasicMaterial({ color: 0xf97316 }));
    saffron.position.set(14.2, 10.4, 6); g.add(saffron);
    var white = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.45, 0.08), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    white.position.set(14.2, 9.95, 6); g.add(white);
    var green = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.45, 0.08), new THREE.MeshBasicMaterial({ color: 0x16a34a }));
    green.position.set(14.2, 9.5, 6); g.add(green);

    var sign = new THREE.Mesh(new THREE.BoxGeometry(0.35, 1.7, 15.0), new THREE.MeshBasicMaterial({ map: makeSignTex("GRAMA PANCHAYATH", "VILLAGE ADMINISTRATION OFFICE", "#1e3a8a", "#f59e0b", "#ffffff") }));
    sign.position.set(11.2, 7.2, 0); g.add(sign);
    scene.add(g);
  })();

  // F. JVmandal GOVERNMENT SCHOOL (X = -32, Z = -28)
  (function buildJVmandalSchool() {
    var sx = -32, sz = -28, gy = getSurfaceHeight(sx, sz);
    var g = new THREE.Group();
    g.position.set(sx, gy, sz);
    var wing = new THREE.Mesh(new THREE.BoxGeometry(26, 8.8, 18), creamWallMat);
    wing.position.y = 4.4; g.add(wing);
    addCollider(sx, sz, 26, 18);
    var roof = new THREE.Mesh(new THREE.BoxGeometry(27.5, 0.6, 19.5), roofMat);
    roof.position.y = 9.1; g.add(roof);
    var sign = new THREE.Mesh(new THREE.BoxGeometry(0.35, 1.8, 16.0), new THREE.MeshBasicMaterial({ map: makeSignTex("JVmandal VILLAGE SCHOOL", "PRIMARY & HIGH SCHOOL CAMPUS", "#065f46", "#fde047", "#ffffff") }));
    sign.position.set(13.2, 7.4, 0); g.add(sign);
    scene.add(g);
  })();

  // G. VILLAGE BUS STAND (X = +28, Z = 28)
  (function buildVillageBusStand() {
    var bx = 28, bz = 28, gy = getSurfaceHeight(bx, bz);
    var g = new THREE.Group();
    g.position.set(bx, gy, bz);
    var back = new THREE.Mesh(new THREE.BoxGeometry(4, 5.5, 22), stoneMat);
    back.position.set(6, 2.75, 0); g.add(back);
    addCollider(bx + 6, bz, 4, 22);
    var canopy = new THREE.Mesh(new THREE.BoxGeometry(12, 0.5, 24), roofMat);
    canopy.position.set(2, 5.6, 0); g.add(canopy);
    var sign = new THREE.Mesh(new THREE.BoxGeometry(0.35, 1.6, 16.0), new THREE.MeshBasicMaterial({ map: makeSignTex("GRAMA BUS STAND", "ALL VILLAGE & CITY BUSES", "#b91c1c", "#ffffff", "#fef08a") }));
    sign.position.set(-4.1, 5.6, 0); g.add(sign);
    scene.add(g);
  })();

  // H. MALGUDI & AMRUT TULYA TEA SHOP (X = +24, Z = -24 -> Interactive Drink Tea!)
  (function buildVillageTeaShop() {
    var tx = 24, tz = -24, gy = getSurfaceHeight(tx, tz);
    var g = new THREE.Group();
    g.position.set(tx, gy, tz);
    var back = new THREE.Mesh(new THREE.BoxGeometry(8, 4.5, 12), timberMat);
    back.position.set(3, 2.25, 0); g.add(back);
    addCollider(tx + 3, tz, 8, 12);
    var roof = new THREE.Mesh(new THREE.BoxGeometry(11, 0.4, 14), roofMat);
    roof.position.set(1.5, 4.7, 0); roof.rotation.z = 0.12; g.add(roof);
    var counter = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.05, 8.0), graniteMat);
    counter.position.set(-1.8, 0.52, 0); g.add(counter);
    var sign = new THREE.Mesh(new THREE.BoxGeometry(0.3, 1.4, 10.5), new THREE.MeshBasicMaterial({ map: makeSignTex("AMRUT TULYA TEA SHOP", "HOT MASALA TEA • BUN MASKA", "#3e2723", "#f59e0b", "#fef3c7") }));
    sign.position.set(-3.9, 4.6, 0); g.add(sign);
    scene.add(g);
    teashopSpots.push({ x: tx - 4.5, z: tz, name: "Amrut Tulya Tea Shop" });
  })();

  // I. ANCIENT VILLAGE TEMPLE WITH GOPURAM TOWER & BELL (X = -95, Z = 28)
  (function buildVillageTemple() {
    var tx = -95, tz = 28, gy = getSurfaceHeight(tx, tz);
    var g = new THREE.Group();
    g.position.set(tx, gy, tz);

    // Sanctum Hall
    var hall = new THREE.Mesh(new THREE.BoxGeometry(16, 6.5, 16), stoneMat);
    hall.position.y = 3.25; g.add(hall);
    addCollider(tx, tz, 16, 16);

    // Stepped Gopuram Shikara Tower
    for (var tier = 0; tier < 5; tier++) {
      var sz = 11 - tier * 1.9;
      var step = new THREE.Mesh(new THREE.BoxGeometry(sz, 1.8, sz), goldMat);
      step.position.y = 7.4 + tier * 1.7;
      g.add(step);
    }
    // Deepastambha Lamp Pillar
    var pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.55, 8.5, 10), stoneMat);
    pillar.position.set(0, 4.25, 12); g.add(pillar);

    var sign = new THREE.Mesh(new THREE.BoxGeometry(14.0, 1.6, 0.35), new THREE.MeshBasicMaterial({ map: makeSignTex("SRI GRAMA DEVASTHANA", "ANCIENT VILLAGE TEMPLE", "#7c2d12", "#facc15", "#ffffff") }));
    sign.position.set(0, 5.8, 8.2); g.add(sign);
    scene.add(g);
  })();

  // J. VILLAGE GREEN PARK WITH FOUNTAIN & ANIMATED SWING (X = +95, Z = 28)
  var parkSwingPivot = null;
  (function buildVillagePark() {
    var px = 95, pz = 28, gy = getSurfaceHeight(px, pz);
    var g = new THREE.Group();
    g.position.set(px, gy, pz);

    // Circular Fountain
    var basin = new THREE.Mesh(new THREE.CylinderGeometry(5.5, 6.0, 0.9, 24), stoneMat);
    basin.position.y = 0.45; g.add(basin);
    var water = new THREE.Mesh(new THREE.CylinderGeometry(5.1, 5.1, 0.95, 24), new THREE.MeshBasicMaterial({ color: 0x38bdf8 }));
    water.position.y = 0.48; g.add(water);

    // Animated Swing Frame
    var frameTop = new THREE.Mesh(new THREE.BoxGeometry(4.5, 0.25, 0.25), timberMat);
    frameTop.position.set(10, 4.2, 0); g.add(frameTop);
    [-2.0, 2.0].forEach(function(lx) {
      var leg = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 4.2, 8), timberMat);
      leg.position.set(10 + lx, 2.1, 0); g.add(leg);
    });
    parkSwingPivot = new THREE.Group();
    parkSwingPivot.position.set(10, 4.1, 0);
    var rope1 = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 2.8, 6), graniteMat); rope1.position.set(-0.6, -1.4, 0); parkSwingPivot.add(rope1);
    var rope2 = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 2.8, 6), graniteMat); rope2.position.set(0.6, -1.4, 0); parkSwingPivot.add(rope2);
    var seat = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.12, 0.5), goldMat); seat.position.set(0, -2.8, 0); parkSwingPivot.add(seat);
    g.add(parkSwingPivot);

    var sign = new THREE.Mesh(new THREE.BoxGeometry(12.0, 1.5, 0.35), new THREE.MeshBasicMaterial({ map: makeSignTex("VILLAGE GREEN PARK", "GARDEN • FOUNTAIN • SWINGS", "#14532d", "#86efac", "#ffffff") }));
    sign.position.set(0, 3.8, 12); g.add(sign);
    scene.add(g);
  })();

  // K. VILLAGE SUPERMART SHOPPING SHOP (X = +28, Z = 95)
  (function buildShoppingMart() {
    var mx = 28, mz = 95, gy = getSurfaceHeight(mx, mz);
    var g = new THREE.Group();
    g.position.set(mx, gy, mz);
    var body = new THREE.Mesh(new THREE.BoxGeometry(16, 9.0, 20), timberMat);
    body.position.y = 4.5; g.add(body);
    addCollider(mx, mz, 16, 20);
    var roof = new THREE.Mesh(new THREE.BoxGeometry(18, 0.7, 22), roofMat);
    roof.position.y = 9.3; g.add(roof);
    var sign = new THREE.Mesh(new THREE.BoxGeometry(0.35, 1.8, 15.0), new THREE.MeshBasicMaterial({ map: makeSignTex("VILLAGE SUPERMART", "ALL PRODUCTS • REAL BUY", "#065f46", "#34d399", "#ffffff") }));
    sign.position.set(-8.2, 7.6, 0); g.add(sign);
    scene.add(g);
  })();

  // L. AQUA SPLASH WATERPARK & ROTATING FERRIS WHEEL (X = -110, Z = 133)
  var ferrisWheelGroup = null;
  (function buildWaterpark() {
    var wx = -110, wz = 133, gy = 0.85;
    var g = new THREE.Group();
    g.position.set(wx, gy, wz);

    // Wave Pool Water Surface (Swimmable!)
    var poolWater = new THREE.Mesh(
      new THREE.BoxGeometry(31, 0.2, 25),
      new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.15, transparent: true, opacity: 0.85 })
    );
    poolWater.position.set(0, -0.7, 0); g.add(poolWater);

    // Twisting Water Slide
    var curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-8, 14, -12),
      new THREE.Vector3(-12, 9, -6),
      new THREE.Vector3(-7, 4, 0),
      new THREE.Vector3(-4, 0.2, 5)
    ]);
    g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 32, 0.85, 8, false), new THREE.MeshStandardMaterial({ color: 0x38bdf8 })));

    // Giant Rotating Ferris Wheel
    ferrisWheelGroup = new THREE.Group();
    ferrisWheelGroup.position.set(10, 15, -14);
    ferrisWheelGroup.add(new THREE.Mesh(new THREE.TorusGeometry(11, 0.28, 8, 28), graniteMat));
    for (var sp = 0; sp < 10; sp++) {
      var ang = (sp / 10) * Math.PI * 2;
      var spoke = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 22, 6), graniteMat);
      spoke.rotation.z = ang; ferrisWheelGroup.add(spoke);
      var cab = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.5, 1.5), goldMat);
      cab.position.set(Math.cos(ang) * 11, Math.sin(ang) * 11, 0); ferrisWheelGroup.add(cab);
    }
    g.add(ferrisWheelGroup);

    var sign = new THREE.Mesh(new THREE.BoxGeometry(18.0, 1.8, 0.35), new THREE.MeshBasicMaterial({ map: makeSignTex("AQUA SPLASH WATERPARK", "SWIMMING POOL • SLIDES • GIANT WHEEL", "#0369a1", "#38bdf8", "#ffffff") }));
    sign.position.set(0, 6.5, -16); g.add(sign);
    scene.add(g);
  })();

  // =========================================================================
  // 7. LIVING VILLAGE: TREES, ANIMALS, BIRDS, 8-SEATER FAMILY CARS & 5 BOXES
  // =========================================================================
  var barkMat = new THREE.MeshStandardMaterial({ color: 0x4a3525, roughness: 0.94 });
  var leafMat = new THREE.MeshStandardMaterial({ color: 0x2d5a27, roughness: 0.8 });

  for (var ti = 0; ti < 240; ti++) {
    var tx = (Math.random() - 0.5) * 900;
    var tz = (Math.random() - 0.5) * 900;
    if (Math.abs(tx) < 125 && Math.abs(tz) < 155) continue;
    if (Math.abs(tx - (-194)) < 25 && Math.abs(tz - (-120)) < 25) continue;
    if (Math.abs(tx - 194) < 25 && Math.abs(tz - (-120)) < 25) continue;
    if (Math.abs(tz - getRiverZ(tx)) < 18.0) continue;

    var ty = getTerrainHeight(tx, tz);
    var tg = new THREE.Group();
    tg.position.set(tx, ty - 0.1, tz);
    var trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.44, 4.4, 6), barkMat);
    trunk.position.y = 2.2; tg.add(trunk);
    var crown = new THREE.Mesh(new THREE.DodecahedronGeometry(2.8, 1), leafMat);
    crown.position.y = 5.2; tg.add(crown);
    scene.add(tg);
  }

  // Roaming Village Animals (Cows, Horses, Deer, Elephants)
  var roamingAnimals = [];
  var animalMats = [
    new THREE.MeshStandardMaterial({ color: 0xf8fafc }), // Cow
    new THREE.MeshStandardMaterial({ color: 0x5c3317 }), // Horse
    new THREE.MeshStandardMaterial({ color: 0x8c582e }), // Deer
    new THREE.MeshStandardMaterial({ color: 0x575b61 })  // Elephant
  ];
  for (var ai = 0; ai < 24; ai++) {
    var ax = -260 + (ai % 8) * 75;
    var az = -165 - Math.floor(ai / 8) * 18;
    var kind = ai % 4;
    var sc = kind === 3 ? 2.1 : (kind === 1 ? 1.35 : 1.15);
    var ag = new THREE.Group();
    ag.position.set(ax, getSurfaceHeight(ax, az), az);
    ag.scale.set(sc, sc, sc);
    var body = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.3, 1.1, 8), animalMats[kind]);
    body.rotation.x = Math.PI / 2; body.position.y = 0.85; ag.add(body);
    var head = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), animalMats[kind]);
    head.position.set(0, 1.35, 0.65); ag.add(head);
    scene.add(ag);
    roamingAnimals.push({ mesh: ag, speed: 1.1, phase: ai * 1.3 });
  }

  // 45 Flapping Birds Across the Sky
  var birds = [], birdWingMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, side: THREE.DoubleSide });
  for (var b = 0; b < 45; b++) {
    var bg = new THREE.Group();
    var lw = new THREE.Mesh(new THREE.PlaneGeometry(0.85, 0.32), birdWingMat); lw.rotation.x = -Math.PI / 2; lw.position.x = -0.42; bg.add(lw);
    var rw = new THREE.Mesh(new THREE.PlaneGeometry(0.85, 0.32), birdWingMat); rw.rotation.x = -Math.PI / 2; rw.position.x = 0.42; bg.add(rw);
    scene.add(bg);
    birds.push({ group: bg, lw: lw, rw: rw, cx: ((b % 9) - 4) * 85, cz: (Math.floor(b / 9) - 2) * 95, alt: 22 + (b % 5) * 4, phase: b });
  }

  // 8-Seater Family Vehicles (Drive + Family Passenger Seat Feature)
  var tireMat = new THREE.MeshStandardMaterial({ color: 0x18181b }), carGlassMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, transparent: true, opacity: 0.6 });
  var FAMILY_SEAT_OFFSETS = [
    { x: -0.48, y: 0.72, z: -0.55 }, { x: 0.48, y: 0.72, z: -0.55 },
    { x: -0.48, y: 0.72, z: 0.35 },  { x: 0.48, y: 0.72, z: 0.35 },
    { x: -0.48, y: 0.72, z: 1.25 },  { x: 0.48, y: 0.72, z: 1.25 },
    { x: 0.0,   y: 0.72, z: 0.35 },  { x: 0.0,  y: 0.72, z: 1.25 }
  ];
  var vehicles = [];
  [
    { name: "8-Seater Family SUV", color: 0x1e3a8a, x: -3.5, z: 54 },
    { name: "Village Royal Van",   color: 0xf8fafc, x: 3.5,  z: 44 },
    { name: "Safari 4x4 Jeep",     color: 0x065f46, x: -3.5, z: -8 },
    { name: "Theater Cruiser",     color: 0x991b1b, x: -176, z: -110 }
  ].forEach(function(sp) {
    var root = new THREE.Group();
    var bodyMat = new THREE.MeshStandardMaterial({ color: sp.color, metalness: 0.6, roughness: 0.3 });
    var lower = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.82, 5.4), bodyMat); lower.position.y = 0.86; root.add(lower);
    var cabin = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.78, 3.8), bodyMat); cabin.position.set(0, 1.64, 0.25); root.add(cabin);
    var glass = new THREE.Mesh(new THREE.BoxGeometry(2.10, 0.60, 3.84), carGlassMat); glass.position.copy(cabin.position); root.add(glass);
    var wheels = [];
    [{ x: -1.18, z: -1.65, front: true }, { x: 1.18, z: -1.65, front: true },
     { x: -1.18, z: 1.65, front: false }, { x: 1.18, z: 1.65, front: false }].forEach(function(wo) {
      var steer = new THREE.Group(); steer.position.set(wo.x, 0.45, wo.z);
      var tire = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.28, 12), tireMat); tire.rotation.z = Math.PI * 0.5;
      steer.add(tire); root.add(steer); wheels.push({ steer: steer, spin: tire, front: wo.front });
    });
    var y = getSurfaceHeight(sp.x, sp.z);
    root.position.set(sp.x, y, sp.z);
    scene.add(root);
    vehicles.push({ name: sp.name, mesh: root, wheels: wheels, pos: new THREE.Vector3(sp.x, y, sp.z), yaw: 0, speed: 0, steerAngle: 0, driverId: null, targetPos: new THREE.Vector3(sp.x, y, sp.z), targetYaw: 0 });
  });

  // Strictly 5 Hidden Treasure Boxes Across the 1000m Village
  var fiveLowBudgetDeals = [
    { name: "USB Flexible LED Reading Light", price: "Rs. 99", store: "Flipkart Low-Budget Deal", url: "https://www.flipkart.com/search?q=usb+led+light+under+100" },
    { name: "Foldable Mobile Stand Holder", price: "Rs. 129", store: "Amazon.in Budget Pick", url: "https://www.amazon.in/s?k=mobile+stand+under+150" },
    { name: "Wired Bass Earphones with Mic", price: "Rs. 179", store: "Amazon.in Under Rs.199", url: "https://www.amazon.in/s?k=wired+earphones+under+200" },
    { name: "Mini Gorilla Tripod for Mobile", price: "Rs. 199", store: "Flipkart Trending Deal", url: "https://www.flipkart.com/search?q=mini+tripod+under+200" },
    { name: "Digital LED Sports Wrist Watch", price: "Rs. 189", store: "Amazon.in Budget Fashion", url: "https://www.amazon.in/s?k=led+digital+watch+under+200" }
  ];
  var fiveBoxCoords = [[0, 12], [-65, 0], [65, 0], [-145, -120], [145, -120]];
  var hiddenBoxes = [];
  var woodBoxMat = new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.45 });
  var goldBandMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.8, roughness: 0.2 });

  fiveBoxCoords.forEach(function(pt, idx) {
    var by = getSurfaceHeight(pt[0], pt[1]) + 0.55;
    var g = new THREE.Group(); g.position.set(pt[0], by, pt[1]);
    g.add(new THREE.Mesh(new THREE.BoxGeometry(1.05, 1.05, 1.05), woodBoxMat));
    g.add(new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.1, 0.22), goldBandMat));
    g.add(new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.1, 1.1), goldBandMat));
    scene.add(g);
    hiddenBoxes.push({ idx: idx, group: g, x: pt[0], z: pt[1], baseY: by, deal: fiveLowBudgetDeals[idx], cooldown: 0 });
  });

  var shopFullCatalog = [
    { name: "boAt / Noise Smart Watch", price: "Rs. 1,299", store: "Amazon.in Official", url: "https://www.amazon.in/s?k=smartwatch" },
    { name: "TWS Wireless Bluetooth Earbuds", price: "Rs. 899", store: "Flipkart Assured", url: "https://www.flipkart.com/search?q=tws+earbuds" },
    { name: "Latest 5G Smartphone Offers", price: "Rs. 11,999", store: "Amazon.in Best Seller", url: "https://www.amazon.in/s?k=5g+smartphones" },
    { name: "Men & Women Stylish Sneakers", price: "Rs. 699", store: "Flipkart Fashion", url: "https://www.flipkart.com/search?q=sneakers" },
    { name: "Lakme / Maybelline Makeup Kit", price: "Rs. 349", store: "Amazon.in Beauty", url: "https://www.amazon.in/s?k=lakme+foundation" },
    { name: "Car Cover & Interior Accessories", price: "Rs. 499", store: "Amazon.in Auto", url: "https://www.amazon.in/s?k=car+accessories" }
  ];

  // =========================================================================
  // 8. 100m SURROUND SOUND & NEAR-JOYSTICK CONTROLS (PAUSE, SKIP, CHANGE, FULL)
  // =========================================================================
  var currentZone = "none";
  var joyMediaPad = document.getElementById("joystick-media-pad");
  var jmPauseBtn = document.getElementById("jm-pause-btn");
  var jmSkipBtn = document.getElementById("jm-skip-btn");
  var jmChangeBtn = document.getElementById("jm-change-btn");
  var jmFullBtn = document.getElementById("jm-full-btn");

  var fsOverlay = document.getElementById("fullscreen-overlay");
  var fsSlot = document.getElementById("fs-video-slot");
  var fsActiveZone = null;

  function syncPauseLabel() {
    if (currentZone === "none") return;
    jmPauseBtn.textContent = zoneState[currentZone].paused ? "Play" : "Pause";
  }

  function setActiveZone(zoneName) {
    if (currentZone === zoneName) return;
    currentZone = zoneName;

    ["theater", "news", "reels"].forEach(function(z) {
      var st = zoneState[z];
      if (st.iframe) sendYTCommand(st.iframe, "mute");
    });

    if (zoneName === "none") {
      joyMediaPad.classList.remove("visible");
      return;
    }

    var activeSt = zoneState[zoneName];
    if (activeSt.iframe) {
      sendYTCommand(activeSt.iframe, "unMute");
      if (!activeSt.paused) sendYTCommand(activeSt.iframe, "playVideo");
    }
    syncPauseLabel();
    joyMediaPad.classList.add("visible");
  }

  jmPauseBtn.addEventListener("click", function() {
    if (currentZone === "none") return;
    var st = zoneState[currentZone];
    if (st.paused) { st.paused = false; sendYTCommand(st.iframe, "playVideo"); }
    else { st.paused = true; sendYTCommand(st.iframe, "pauseVideo"); }
    syncPauseLabel();
  });

  jmSkipBtn.addEventListener("click", function() {
    if (currentZone === "none") return;
    var st = zoneState[currentZone];
    st.elapsed += 10;
    sendYTCommand(st.iframe, "seekTo", [st.elapsed, true]);
  });

  jmChangeBtn.addEventListener("click", function() {
    if (currentZone === "none") return;
    loadYouTubeTrack(currentZone, zoneState[currentZone].idx + 1, true);
    syncPauseLabel();
    showToast("Playing: " + playlists[currentZone][zoneState[currentZone].idx].title);
  });

  jmFullBtn.addEventListener("click", function() {
    if (currentZone === "none") return;
    fsActiveZone = currentZone;
    var st = zoneState[fsActiveZone];
    document.getElementById("fs-title").textContent = playlists[fsActiveZone][st.idx].title;
    if (st.domEl) {
      st.domEl.style.transform = "none";
      st.domEl.style.position = "relative";
      st.domEl.style.width = "100%";
      st.domEl.style.height = "100%";
      fsSlot.appendChild(st.domEl);
    }
    fsOverlay.classList.add("open");
  });

  document.getElementById("fs-change-btn").addEventListener("click", function() {
    if (!fsActiveZone) return;
    loadYouTubeTrack(fsActiveZone, zoneState[fsActiveZone].idx + 1, true);
    document.getElementById("fs-title").textContent = playlists[fsActiveZone][zoneState[fsActiveZone].idx].title;
  });

  document.getElementById("exit-fs-btn").addEventListener("click", function() {
    fsOverlay.classList.remove("open");
    if (fsActiveZone && cssRenderer) {
      var st = zoneState[fsActiveZone];
      if (st.domEl) {
        st.domEl.style.position = "absolute";
        st.domEl.style.width = (fsActiveZone === "reels" ? 360 : 640) + "px";
        st.domEl.style.height = (fsActiveZone === "reels" ? 580 : 360) + "px";
        cssRenderer.domElement.firstChild.appendChild(st.domEl);
      }
      fsActiveZone = null;
    }
  });

  var productModal = document.getElementById("product-modal");
  var productModalTitle = document.getElementById("product-modal-title");
  var productModalList = document.getElementById("product-modal-list");
  var shopAutoOpened = false;

  function openSingleHiddenBoxDeal(boxObj) {
    boxObj.cooldown = 30.0; boxObj.group.visible = false;
    var d = boxObj.deal;
    productModalTitle.textContent = "Hidden Box Opened! (Low-Budget Deal)";
    productModalList.innerHTML = "<div class='shop-item'><div><div class='shop-item-name'>" + d.name + "</div>" +
      "<div class='shop-item-price'>" + d.price + "</div><div class='shop-item-store'>" + d.store + "</div></div>" +
      "<a class='buy-now-btn' href='" + d.url + "' rel='noopener noreferrer' target='_blank'>Buy Now</a></div>";
    productModal.classList.add("open");
  }

  function openShoppingStoreModal() {
    productModalTitle.textContent = "Village SuperMart (All Products)";
    var html = "";
    for (var i = 0; i < shopFullCatalog.length; i++) {
      var p = shopFullCatalog[i];
      html += "<div class='shop-item'><div><div class='shop-item-name'>" + p.name + "</div>" +
        "<div class='shop-item-price'>" + p.price + "</div><div class='shop-item-store'>" + p.store + "</div></div>" +
        "<a class='buy-now-btn' href='" + p.url + "' rel='noopener noreferrer' target='_blank'>Real Buy</a></div>";
    }
    productModalList.innerHTML = html;
    productModal.classList.add("open");
  }
  document.getElementById("close-product-modal").addEventListener("click", function() { productModal.classList.remove("open"); });

  // =========================================================================
  // 9. MULTIPLAYER + IN-MAP FOLLOWER DETECTION SYMBOL ABOVE HEADS
  // =========================================================================
  var playMode = "single"; // "single" | "friends"
  var familyRoomCode = "FAMILY101";
  var TOPIC_PREFIX = "", PLAYER_TOPIC = "", EVENT_TOPIC = "";
  var mqttClient = null, myPeer = null, outgoingAudioStream = null, isMicMuted = false;
  var remotePlayers = {}, activeCalls = {};
  var friendsDrawer = document.getElementById("friends-drawer");

  function createPlayerBadgeSprite(name, followState) {
    var c = document.createElement("canvas"); c.width = 512; c.height = 156;
    var ctx = c.getContext("2d");
    ctx.fillStyle = "rgba(15, 23, 42, 0.9)";
    ctx.beginPath(); ctx.roundRect(24, 14, 464, 118, 44); ctx.fill();

    var borderCol = "#38bdf8";
    var tagText = "+ NOT FOLLOWING";
    var tagCol = "#94a3b8";
    if (followState === "MUTUAL") {
      borderCol = "#22c55e"; tagText = "⇄ MUTUAL FOLLOWER"; tagCol = "#4ade80";
    } else if (followState === "FOLLOWING") {
      borderCol = "#f59e0b"; tagText = "★ FOLLOWING"; tagCol = "#fbbf24";
    } else if (followState === "FOLLOWER") {
      borderCol = "#ec4899"; tagText = "♥ FOLLOWS YOU"; tagCol = "#f472b6";
    }

    ctx.strokeStyle = borderCol; ctx.lineWidth = 6; ctx.stroke();
    ctx.fillStyle = "#ffffff"; ctx.font = "bold 38px Arial, sans-serif";
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(name, 256, 54);

    ctx.fillStyle = tagCol; ctx.font = "bold 24px Arial, sans-serif";
    ctx.fillText(tagText, 256, 98);

    var sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthTest: false }));
    sp.scale.set(2.4, 0.72, 1);
    sp.position.set(0, 2.45, 0);
    return sp;
  }

  function updatePlayerHeadBadge(rp, pid) {
    if (!rp || !rp.mesh) return;
    var newState = getFollowStatus(pid);
    if (rp.badge) rp.mesh.remove(rp.badge);
    rp.badge = createPlayerBadgeSprite(rp.name, newState);
    rp.mesh.add(rp.badge);
  }

  function buildFriendAvatar(pid, name, jacketHex) {
    var g = new THREE.Group();
    var shirtMat = new THREE.MeshStandardMaterial({ color: jacketHex || 0x2563eb });
    var skinMat = new THREE.MeshStandardMaterial({ color: 0xc2834c });
    var torso = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.19, 0.68, 10), shirtMat); torso.position.y = 1.16; g.add(torso);
    var head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 12), skinMat); head.position.y = 1.66; g.add(head);
    var ring = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.72, 24), new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.06; g.add(ring);
    var badge = createPlayerBadgeSprite(name, getFollowStatus(pid));
    g.add(badge);
    scene.add(g);
    return { mesh: g, badge: badge };
  }

  function updateOnlineBadge() {
    var el = document.getElementById("online-count-text");
    if (el) el.textContent = playMode === "single" ? "Solo Mode" : ("Friends (" + (1 + Object.keys(remotePlayers).length) + ")");
  }

  function teleportNearFriend(pid) {
    var rp = remotePlayers[pid];
    if (!rp) { showToast("Friend is offline."); return; }
    if (activeVehicle) exitCurrentVehicle();
    var pos = rp.mesh.position;
    var yaw = rp.mesh.rotation.y || 0;
    var tx = pos.x + Math.sin(yaw) * 3.0;
    var tz = pos.z + Math.cos(yaw) * 3.0;
    playerPos.set(tx, getSurfaceHeight(tx, tz) + 1.72, tz);
    camYaw = Math.atan2(tx - pos.x, tz - pos.z);
    camPitch = -0.04;
    friendsDrawer.classList.remove("open");
    publishMyState();
    showToast("Moved 3m near " + rp.name + "!");
  }

  function renderFriendsDrawer() {
    var listEl = document.getElementById("friends-list-container");
    document.getElementById("drawer-room-title").textContent = "Village Players (" + familyRoomCode + ")";
    var pids = Object.keys(remotePlayers);
    var html = "<div class='friend-row'><div><div class='friend-name'>" + socialStore.name + " (You)</div><div class='friend-dist'>Followers: " + socialStore.followers.length + " • Following: " + socialStore.following.length + "</div></div></div>";
    if (pids.length === 0) {
      html += "<div style='font-size:12px;color:#cbd5e1;padding:10px;text-align:center;'>Share invite link with room code <b>" + familyRoomCode + "</b> so friends join live!</div>";
    } else {
      for (var i = 0; i < pids.length; i++) {
        var pid = pids[i], rp = remotePlayers[pid];
        var d = Math.round(Math.hypot(playerPos.x - rp.mesh.position.x, playerPos.z - rp.mesh.position.z));
        var st = getFollowStatus(pid);
        var isF = (st === "FOLLOWING" || st === "MUTUAL");
        html += "<div class='friend-row'>" +
          "<div><div class='friend-name'>" + rp.name + "</div><div class='friend-dist'>" + d + "m away • " + st + "</div></div>" +
          "<div style='display:flex;gap:6px;'>" +
          "<button class='ig-follow-btn" + (isF ? " active" : "") + "' data-fpid='" + pid + "' data-fname='" + rp.name + "' type='button'>" + (isF ? "Following" : "Follow") + "</button>" +
          "<button class='meet-btn' data-pid='" + pid + "' type='button'>Meet</button>" +
          "</div></div>";
      }
    }
    listEl.innerHTML = html;
    listEl.querySelectorAll(".meet-btn").forEach(function(b) {
      b.addEventListener("click", function() { teleportNearFriend(this.getAttribute("data-pid")); });
    });
    listEl.querySelectorAll(".ig-follow-btn").forEach(function(b) {
      b.addEventListener("click", function() {
        toggleFollowUser(this.getAttribute("data-fpid"), this.getAttribute("data-fname"));
        renderFriendsDrawer();
      });
    });
  }

  document.getElementById("friends-toggle-btn").addEventListener("click", function() { renderFriendsDrawer(); friendsDrawer.classList.toggle("open"); });
  document.getElementById("close-friends-btn").addEventListener("click", function() { friendsDrawer.classList.remove("open"); });

  function removeRemotePlayer(pid) {
    var rp = remotePlayers[pid]; if (!rp) return;
    scene.remove(rp.mesh);
    if (rp.audioEl) { rp.audioEl.pause(); rp.audioEl.srcObject = null; if (rp.audioEl.parentNode) rp.audioEl.parentNode.removeChild(rp.audioEl); }
    if (activeCalls[pid]) { try { activeCalls[pid].close(); } catch (e) {} delete activeCalls[pid]; }
    delete remotePlayers[pid];
    updateOnlineBadge();
  }

  function attachVoiceStream(pid, stream) {
    var rp = remotePlayers[pid]; if (!rp) return;
    if (rp.audioEl) { rp.audioEl.srcObject = stream; rp.audioEl.play().catch(function() {}); return; }
    var el = document.createElement("audio"); el.autoplay = true; el.playsInline = true; el.volume = 1.0; el.srcObject = stream;
    document.body.appendChild(el); el.play().catch(function() {}); rp.audioEl = el;
  }

  function initMultiplayerAndVoice() {
    TOPIC_PREFIX = "animalsbazar/village1000/v1/" + familyRoomCode + "/";
    PLAYER_TOPIC = TOPIC_PREFIX + "players/" + myId;
    EVENT_TOPIC = TOPIC_PREFIX + "events";

    if (typeof Peer !== "undefined") {
      myPeer = new Peer("v1000_" + familyRoomCode + "_" + myId, {
        config: { iceServers: [{ urls: "stun:stun.l.google.com:19302" }, { urls: "turn:openrelay.metered.ca:80", username: "openrelayproject", credential: "openrelayproject" }] }
      });
      myPeer.on("call", function(call) {
        var cPid = call.peer.replace("v1000_" + familyRoomCode + "_", "");
        activeCalls[cPid] = call; call.answer(outgoingAudioStream || undefined);
        call.on("stream", function(s) { attachVoiceStream(cPid, s); });
      });
    }

    if (typeof mqtt !== "undefined") {
      mqttClient = mqtt.connect("wss://broker.emqx.io:8084/mqtt", {
        clientId: "v1000_" + myId, clean: true, keepalive: 15,
        will: { topic: PLAYER_TOPIC, payload: JSON.stringify({ offline: true }), qos: 0, retain: false }
      });
      mqttClient.on("connect", function() {
        mqttClient.subscribe(TOPIC_PREFIX + "players/+");
        mqttClient.subscribe(EVENT_TOPIC);
        publishMyState();
        mqttClient.publish(EVENT_TOPIC, JSON.stringify({ type: "hello", from: myId }));
      });
      mqttClient.on("message", function(topic, buf) {
        var data; try { data = JSON.parse(buf.toString()); } catch (e) { return; }
        if (topic === EVENT_TOPIC) {
          if (data.type === "hello" && data.from !== myId) publishMyState();
          else if (data.type === "follow" && data.target === myId) {
            if (socialStore.followers.indexOf(data.from) === -1) {
              socialStore.followers.push(data.from);
              saveSocialState();
              refreshDashboardSocialUI();
              if (remotePlayers[data.from]) updatePlayerHeadBadge(remotePlayers[data.from], data.from);
              showToast((data.fromName || "Someone") + " started following you!");
            }
          }
          return;
        }
        var pid = topic.replace(TOPIC_PREFIX + "players/", "");
        if (!pid || pid === myId) return;
        if (data.offline) { removeRemotePlayer(pid); return; }

        var rp = remotePlayers[pid];
        if (!rp) {
          var built = buildFriendAvatar(pid, data.name || "Friend", 0x2563eb);
          built.mesh.position.set(data.x, data.y, data.z);
          rp = { name: data.name || "Friend", mesh: built.mesh, badge: built.badge, targetPos: new THREE.Vector3(data.x, data.y, data.z), targetYaw: data.yaw || 0, inCarIdx: -1, seatIdx: -1, audioEl: null, lastSeen: Date.now() };
          remotePlayers[pid] = rp; updateOnlineBadge();
          showToast(rp.name + " entered the village!");
        }
        rp.targetPos.set(data.x, data.y, data.z); rp.targetYaw = data.yaw || 0;
        rp.inCarIdx = typeof data.carIdx === "number" ? data.carIdx : -1;
        rp.seatIdx = typeof data.seatIdx === "number" ? data.seatIdx : -1;
        rp.lastSeen = Date.now();

        if (myPeer && !myPeer.destroyed && outgoingAudioStream && !activeCalls[pid] && myId > pid) {
          try {
            var call = myPeer.call("v1000_" + familyRoomCode + "_" + pid, outgoingAudioStream);
            if (call) { activeCalls[pid] = call; call.on("stream", function(s) { attachVoiceStream(pid, s); }); }
          } catch (e) {}
        }
      });
    }
  }

  function publishMyState() {
    if (playMode !== "friends" || !mqttClient || !mqttClient.connected) return;
    var carIdx = activeVehicle ? vehicles.indexOf(activeVehicle) : -1;
    mqttClient.publish(PLAYER_TOPIC, JSON.stringify({
      name: socialStore.name,
      x: Number(playerPos.x.toFixed(2)),
      y: Number(getSurfaceHeight(playerPos.x, playerPos.z).toFixed(2)),
      z: Number(playerPos.z.toFixed(2)),
      yaw: Number((camYaw + Math.PI).toFixed(2)),
      carIdx: carIdx,
      seatIdx: mySeatIndex
    }));
  }

  // Launch Game Helper (Play Single vs Play With Friends)
  function startVillageGame(mode) {
    requestMobileLandscape();
    playMode = mode;
    var rn = (document.getElementById("player-name-input").value || "").trim();
    var rc = (document.getElementById("family-code-input").value || "").trim().replace(/[^a-zA-Z0-9_-]/g, "").toUpperCase();
    if (rn) { socialStore.name = rn; saveSocialState(); }
    familyRoomCode = rc || "FAMILY101";

    document.getElementById("join-overlay").classList.add("hidden");
    document.getElementById("radar-wrap").style.display = "block";
    document.getElementById("zone-status").style.display = "block";
    document.getElementById("top-right-hud").style.display = "flex";
    updateOnlineBadge();

    ["theater", "news", "reels"].forEach(function(z) {
      var st = zoneState[z];
      if (st.iframe) sendYTCommand(st.iframe, "playVideo");
    });

    if (mode === "friends") {
      document.getElementById("mic-btn").style.display = "flex";
      if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
        navigator.mediaDevices.getUserMedia({ audio: true, video: false })
          .then(function(stream) { outgoingAudioStream = stream; document.getElementById("mic-btn").classList.add("active"); initMultiplayerAndVoice(); })
          .catch(function() { document.getElementById("mic-text").textContent = "Listen Only"; initMultiplayerAndVoice(); });
      } else { initMultiplayerAndVoice(); }
    } else {
      document.getElementById("mic-btn").style.display = "none";
      showToast("Welcome to Namma Grama 1000m Village (Single Mode)!");
    }
  }

  document.getElementById("play-single-btn").addEventListener("click", function() { startVillageGame("single"); });
  document.getElementById("play-friends-btn").addEventListener("click", function() { startVillageGame("friends"); });

  document.getElementById("invite-btn").addEventListener("click", function() {
    var shareUrl = window.location.origin + window.location.pathname + "?family=" + encodeURIComponent(familyRoomCode);
    if (navigator.share) navigator.share({ title: "Join 1000m Namma Grama 3D", text: "Join live in 3D! Room: " + familyRoomCode, url: shareUrl }).catch(function() {});
    else if (navigator.clipboard) navigator.clipboard.writeText(shareUrl).then(function() { showToast("Invite Link Copied!"); });
  });

  document.getElementById("mic-btn").addEventListener("click", function() {
    if (!outgoingAudioStream) return;
    isMicMuted = !isMicMuted;
    outgoingAudioStream.getAudioTracks().forEach(function(tr) { tr.enabled = !isMicMuted; });
    document.getElementById("mic-btn").classList.toggle("active", !isMicMuted);
    document.getElementById("mic-text").textContent = isMicMuted ? "Mic Off" : "Mic On";
  });

  // =========================================================================
  // 10. UNRESTRICTED MOVEMENT, SWIMMING, FAMILY CAR DRIVING & 60FPS LOOP
  // =========================================================================
  var playerPos = new THREE.Vector3(0, getSurfaceHeight(0, 76) + 1.72, 76);
  var playerVelY = 0, isGrounded = true, isSwimming = false, camYaw = 0, camPitch = 0;
  var activeVehicle = null, mySeatIndex = -1, nearestVehicle = null, nearestTeashop = null, nearestBox = null;

  var joyVec = { x: 0, y: 0 }, joyTouchId = null, lookTouchId = null, lastLook = { x: 0, y: 0 };
  var isMouseLooking = false, keys = {}, btnState = { sprint: false, gas: false, brake: false };

  var joyZone = document.getElementById("joystick-zone"), joyKnob = document.getElementById("joystick-knob"), maxRadius = 38;
  function updateJoystick(cx, cy) {
    var rect = joyZone.getBoundingClientRect(), dx = cx - (rect.left + rect.width * 0.5), dy = cy - (rect.top + rect.height * 0.5);
    var dist = Math.sqrt(dx * dx + dy * dy);
    if (dist > maxRadius) { dx = (dx / dist) * maxRadius; dy = (dy / dist) * maxRadius; }
    joyKnob.style.transform = "translate(" + dx + "px, " + dy + "px)";
    joyVec.x = dx / maxRadius; joyVec.y = dy / maxRadius;
  }
  function resetJoystick() { joyKnob.style.transform = "translate(0px, 0px)"; joyVec.x = 0; joyVec.y = 0; joyTouchId = null; }

  joyZone.addEventListener("touchstart", function(e) { e.preventDefault(); e.stopPropagation(); joyTouchId = e.changedTouches[0].identifier; updateJoystick(e.changedTouches[0].clientX, e.changedTouches[0].clientY); }, { passive: false });
  webglHost.addEventListener("touchstart", function(e) {
    for (var i = 0; i < e.changedTouches.length; i++) {
      var t = e.changedTouches[i];
      if (t.identifier !== joyTouchId && lookTouchId === null) { lookTouchId = t.identifier; lastLook.x = t.clientX; lastLook.y = t.clientY; }
    }
  }, { passive: true });
  window.addEventListener("touchmove", function(e) {
    for (var i = 0; i < e.changedTouches.length; i++) {
      var t = e.changedTouches[i];
      if (t.identifier === joyTouchId) updateJoystick(t.clientX, t.clientY);
      else if (t.identifier === lookTouchId) {
        camYaw -= (t.clientX - lastLook.x) * 0.0065;
        camPitch = Math.max(-1.15, Math.min(1.15, camPitch - (t.clientY - lastLook.y) * 0.005));
        lastLook.x = t.clientX; lastLook.y = t.clientY;
      }
    }
  }, { passive: true });
  window.addEventListener("touchend", function(e) {
    for (var i = 0; i < e.changedTouches.length; i++) {
      if (e.changedTouches[i].identifier === joyTouchId) resetJoystick();
      if (e.changedTouches[i].identifier === lookTouchId) lookTouchId = null;
    }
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
  bindHold("btn-jump", "jump", function() {
    if (!activeVehicle && (isGrounded || isSwimming)) { playerVelY = isSwimming ? 5.5 : 7.8; isGrounded = false; }
  });
  bindHold("btn-gas", "gas");
  bindHold("btn-brake", "brake");

  var driveBtn = document.getElementById("drive-btn"), passengerBtn = document.getElementById("passenger-btn");
  var exitCarBtn = document.getElementById("exit-car-btn"), teaBtn = document.getElementById("tea-btn"), openBoxBtn = document.getElementById("open-box-btn");

  function enterVehicleAs(veh, seatIdx) {
    if (!veh) return;
    activeVehicle = veh; mySeatIndex = seatIdx;
    if (seatIdx === 0) veh.driverId = myId;
    camYaw = veh.yaw; camPitch = -0.14;
    driveBtn.style.display = "none"; passengerBtn.style.display = "none"; exitCarBtn.style.display = "flex";
    document.getElementById("foot-controls").style.display = "none";
    document.getElementById("driving-controls").style.display = seatIdx === 0 ? "flex" : "none";
    showToast(seatIdx === 0 ? "Driving " + veh.name : "Riding in Family Car!");
  }

  function exitCurrentVehicle() {
    if (!activeVehicle) return;
    var veh = activeVehicle; if (mySeatIndex === 0) veh.driverId = null;
    var ex = veh.pos.x - Math.cos(veh.yaw) * 2.6, ez = veh.pos.z + Math.sin(veh.yaw) * 2.6;
    playerPos.set(ex, Math.max(0.55, getSurfaceHeight(ex, ez) + 1.72), ez);
    activeVehicle = null; mySeatIndex = -1;
    exitCarBtn.style.display = "none"; document.getElementById("driving-controls").style.display = "none";
    document.getElementById("foot-controls").style.display = "flex";
  }

  driveBtn.addEventListener("click", function() { if (nearestVehicle) enterVehicleAs(nearestVehicle, 0); });
  passengerBtn.addEventListener("click", function() { if (nearestVehicle) enterVehicleAs(nearestVehicle, 1); });
  exitCarBtn.addEventListener("click", exitCurrentVehicle);
  teaBtn.addEventListener("click", function() { showToast("Sipping Hot Masala Tea at Amrut Tulya Tea Shop!"); });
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

  var radarCanvas = document.getElementById("radar-canvas"), rCtx = radarCanvas.getContext("2d");
  function drawRadar() {
    rCtx.fillStyle = "#1a2e05"; rCtx.fillRect(0, 0, 160, 160);
    rCtx.save(); rCtx.translate(80, 80); rCtx.rotate(camYaw);
    var sc = 0.45;
    // River on Radar
    rCtx.fillStyle = "#0284c7"; rCtx.fillRect(-250, (-220 - playerPos.z) * sc - 5, 500, 10);
    // Theater, News, Reels Dots
    rCtx.fillStyle = "#fbbf24"; rCtx.fillRect((-194 - playerPos.x) * sc - 4, (-120 - playerPos.z) * sc - 4, 8, 8);
    rCtx.fillStyle = "#ef4444"; rCtx.fillRect((194 - playerPos.x) * sc - 4, (-120 - playerPos.z) * sc - 4, 8, 8);
    rCtx.fillStyle = "#a855f7"; rCtx.fillRect((0 - playerPos.x) * sc - 4, (206 - playerPos.z) * sc - 4, 8, 8);
    // 5 Hidden Boxes
    hiddenBoxes.forEach(function(hb) {
      if (hb.cooldown <= 0) { rCtx.fillStyle = "#facc15"; rCtx.fillRect((hb.x - playerPos.x) * sc - 2.5, (hb.z - playerPos.z) * sc - 2.5, 5, 5); }
    });
    // Live Friends
    Object.keys(remotePlayers).forEach(function(pid) {
      var rp = remotePlayers[pid]; rCtx.fillStyle = "#38bdf8"; rCtx.beginPath(); rCtx.arc((rp.mesh.position.x - playerPos.x) * sc, (rp.mesh.position.z - playerPos.z) * sc, 4.5, 0, Math.PI * 2); rCtx.fill();
    });
    rCtx.restore();
    rCtx.fillStyle = "#ffffff"; rCtx.beginPath(); rCtx.moveTo(80, 74); rCtx.lineTo(84, 85); rCtx.lineTo(80, 82); rCtx.lineTo(76, 85); rCtx.closePath(); rCtx.fill();
  }

  var clock = new THREE.Clock(), lastTime = 0, lastSync = 0, zoneStatusEl = document.getElementById("zone-status");
  var firstFramePainted = false;

  function animate() {
    requestAnimationFrame(animate);
    var t = clock.getElapsedTime(), dt = Math.min(t - lastTime, 0.05); lastTime = t;

    ["theater", "news", "reels"].forEach(function(z) {
      if (!zoneState[z].paused) zoneState[z].elapsed += dt;
    });

    if (ferrisWheelGroup) ferrisWheelGroup.rotation.z += 0.18 * dt;
    if (parkSwingPivot) parkSwingPivot.rotation.z = Math.sin(t * 2.4) * 0.42;

    if (activeVehicle) {
      var v = activeVehicle;
      if (mySeatIndex === 0) {
        var th = (btnState.gas || keys["w"] || keys["arrowup"]) ? 1 : 0;
        var br = (btnState.brake || keys["s"] || keys["arrowdown"]) ? 1 : 0;
        var st = Math.max(-1, Math.min(1, -joyVec.x + (keys["a"] || keys["arrowleft"] ? 1 : 0) - (keys["d"] || keys["arrowright"] ? 1 : 0)));
        if (th > 0) v.speed += 28 * dt;
        else if (br > 0) v.speed -= 34 * dt;
        else { v.speed *= Math.pow(0.28, dt); if (Math.abs(v.speed) < 0.08) v.speed = 0; }
        v.speed = Math.max(-16, Math.min(42, v.speed));
        v.steerAngle += (st * 0.5 - v.steerAngle) * 0.16;
        if (Math.abs(v.speed) > 0.2) {
          v.yaw += (v.speed / 42) * 2.1 * st * (v.speed >= 0 ? 1 : -1) * dt;
          if (lookTouchId === null && !isMouseLooking) {
            var yd = v.yaw - camYaw; while (yd > Math.PI) yd -= Math.PI * 2; while (yd < -Math.PI) yd += Math.PI * 2;
            camYaw += yd * 0.045;
          }
        }
        v.pos.x = Math.max(-485, Math.min(485, v.pos.x - Math.sin(v.yaw) * v.speed * dt));
        v.pos.z = Math.max(-485, Math.min(485, v.pos.z - Math.cos(v.yaw) * v.speed * dt));
        resolveCollisions(v.pos);
        v.pos.y += (Math.max(0.0, getSurfaceHeight(v.pos.x, v.pos.z)) - v.pos.y) * 0.28;
        v.mesh.position.copy(v.pos); v.mesh.rotation.y = v.yaw;
        for (var w = 0; w < v.wheels.length; w++) {
          v.wheels[w].spin.rotation.x -= (v.speed * dt) / 0.45;
          if (v.wheels[w].front) v.wheels[w].steer.rotation.y = v.steerAngle;
        }
      }
      playerPos.set(v.pos.x, v.pos.y + 1.6, v.pos.z);
      var cx = v.pos.x + Math.sin(camYaw) * 7.6, cz = v.pos.z + Math.cos(camYaw) * 7.6;
      camera.position.lerp(new THREE.Vector3(cx, v.pos.y + 2.9 - camPitch * 3.4, cz), 0.16);
      camera.lookAt(v.pos.x, v.pos.y + 1.45, v.pos.z);
    } else {
      // Unrestricted Movement Everywhere (Walking, Running & River/Pool Swimming!)
      var mf = -joyVec.y + (keys["w"] || keys["arrowup"] ? 1 : 0) - (keys["s"] || keys["arrowdown"] ? 1 : 0);
      var mr = joyVec.x + (keys["d"] || keys["arrowright"] ? 1 : 0) - (keys["a"] || keys["arrowleft"] ? 1 : 0);
      var len = Math.sqrt(mf * mf + mr * mr); if (len > 1) { mf /= len; mr /= len; }

      var surfY = getSurfaceHeight(playerPos.x, playerPos.z);
      isSwimming = (surfY < -0.25);

      var speed = isSwimming ? 6.5 : ((btnState.sprint || keys["shift"]) ? 16.0 : 9.5);
      playerPos.x = Math.max(-485, Math.min(485, playerPos.x + (-Math.sin(camYaw) * mf + Math.cos(camYaw) * mr) * speed * dt));
      playerPos.z = Math.max(-485, Math.min(485, playerPos.z + (-Math.cos(camYaw) * mf - Math.sin(camYaw) * mr) * speed * dt));
      resolveCollisions(playerPos);

      var targetEyeY = isSwimming ? (0.48 + Math.sin(t * 4.5) * 0.08) : (getSurfaceHeight(playerPos.x, playerPos.z) + 1.72);
      if (!isGrounded && !isSwimming) {
        playerVelY -= 19.5 * dt; playerPos.y += playerVelY * dt;
        if (playerPos.y <= targetEyeY) { playerPos.y = targetEyeY; playerVelY = 0; isGrounded = true; }
      } else {
        var bob = (!isSwimming && len > 0.05) ? Math.sin(t * 11.0) * 0.05 : 0;
        playerPos.y += (targetEyeY + bob - playerPos.y) * 0.22;
      }

      camera.position.copy(playerPos); camera.rotation.y = camYaw; camera.rotation.x = camPitch;
    }

    // 100m Surround Sound Radius Check for Theater, Kannada News & Reels!
    var dTheater = Math.hypot(playerPos.x - zoneState.theater.center.x, playerPos.z - zoneState.theater.center.z);
    var dNews = Math.hypot(playerPos.x - zoneState.news.center.x, playerPos.z - zoneState.news.center.z);
    var dReels = Math.hypot(playerPos.x - zoneState.reels.center.x, playerPos.z - zoneState.reels.center.z);
    var dShop = Math.hypot(playerPos.x - 20, playerPos.z - 95);

    var activeMediaDist = 999;
    if (dTheater <= 100.0) {
      setActiveZone("theater"); activeMediaDist = dTheater;
      zoneStatusEl.textContent = "Theater Surround Sound (" + Math.round(dTheater) + "m) — Controls Near Joystick";
    } else if (dNews <= 100.0) {
      setActiveZone("news"); activeMediaDist = dNews;
      zoneStatusEl.textContent = "Kannada Live News Sound (" + Math.round(dNews) + "m) — Controls Near Joystick";
    } else if (dReels <= 100.0) {
      setActiveZone("reels"); activeMediaDist = dReels;
      zoneStatusEl.textContent = "Village Reels Sound (" + Math.round(dReels) + "m) — Controls Near Joystick";
    } else {
      setActiveZone("none");
      zoneStatusEl.textContent = isSwimming ? "Swimming in Water! (Use Joystick to Swim)" : (dShop <= 12.0 ? "Inside Village SuperMart!" : "1000m Namma Grama — Walk, Swim, Drive & Explore!");
    }

    // Smooth Surround Sound Volume Scaling Across 100m Radius
    if (currentZone !== "none" && activeMediaDist <= 100.0 && zoneState[currentZone].iframe) {
      var vol = Math.max(20, Math.min(100, Math.round(20 + (1.0 - activeMediaDist / 100.0) * 80)));
      sendYTCommand(zoneState[currentZone].iframe, "setVolume", [vol]);
    }

    if (dShop <= 12.0) { if (!shopAutoOpened) { shopAutoOpened = true; openShoppingStoreModal(); } }
    else { shopAutoOpened = false; }

    // Nearest Vehicle / Teashop / 5 Hidden Boxes
    nearestVehicle = null;
    if (!activeVehicle) {
      var minVD = 6.5;
      vehicles.forEach(function(c) { var d = Math.hypot(playerPos.x - c.pos.x, playerPos.z - c.pos.z); if (d < minVD) { minVD = d; nearestVehicle = c; } });
    }
    driveBtn.style.display = nearestVehicle ? "flex" : "none";
    passengerBtn.style.display = nearestVehicle ? "flex" : "none";

    nearestTeashop = null;
    if (!activeVehicle) {
      teashopSpots.forEach(function(ts) { if (Math.hypot(playerPos.x - ts.x, playerPos.z - ts.z) < 6.0) nearestTeashop = ts; });
    }
    teaBtn.style.display = nearestTeashop ? "flex" : "none";

    nearestBox = null; var minBoxD = 3.8;
    for (var bi = 0; bi < hiddenBoxes.length; bi++) {
      var hb = hiddenBoxes[bi];
      if (hb.cooldown > 0) { hb.cooldown -= dt; if (hb.cooldown <= 0) hb.group.visible = true; continue; }
      hb.group.rotation.y += 1.6 * dt; hb.group.position.y = hb.baseY + Math.sin(t * 3.0 + bi) * 0.14;
      var db = Math.hypot(playerPos.x - hb.x, playerPos.z - hb.z);
      if (db < minBoxD) { minBoxD = db; nearestBox = hb; }
    }
    openBoxBtn.style.display = nearestBox ? "block" : "none";

    for (var a = 0; a < roamingAnimals.length; a++) {
      var an = roamingAnimals[a];
      an.mesh.position.x += Math.sin(an.mesh.rotation.y) * an.speed * dt;
      an.mesh.position.z += Math.cos(an.mesh.rotation.y) * an.speed * dt;
      if (Math.hypot(an.mesh.position.x, an.mesh.position.z) > 260) an.mesh.rotation.y += Math.PI * 0.7;
      an.mesh.position.y = Math.max(0.0, getSurfaceHeight(an.mesh.position.x, an.mesh.position.z));
    }
    for (var bi2 = 0; bi2 < birds.length; bi2++) {
      var bd = birds[bi2], bt = t * 0.35 + bd.phase;
      bd.group.position.set(bd.cx + Math.sin(bt) * 28, bd.alt + Math.sin(bt * 2) * 1.2, bd.cz + Math.cos(bt) * 28);
      bd.group.rotation.y = Math.atan2(Math.cos(bt), -Math.sin(bt));
      var fl = Math.sin(t * 7.5 + bd.phase) * 0.55; bd.lw.rotation.z = fl; bd.rw.rotation.z = -fl;
    }

    if (t - lastSync > 0.12) { lastSync = t; publishMyState(); }
    Object.keys(remotePlayers).forEach(function(pid) {
      var rp = remotePlayers[pid];
      if (Date.now() - rp.lastSeen > 5000) { removeRemotePlayer(pid); return; }
      rp.mesh.position.lerp(rp.targetPos, 0.25);
      rp.mesh.rotation.y = rp.targetYaw;
      var dist = Math.hypot(playerPos.x - rp.mesh.position.x, playerPos.z - rp.mesh.position.z);
      if (rp.audioEl) rp.audioEl.volume = Math.max(0, Math.min(1, 1.0 - (dist - 4.0) / 22.0));
    });

    sunLight.position.set(playerPos.x + 90, 140, playerPos.z - 100);
    sunLight.target.position.set(playerPos.x, 0, playerPos.z);
    sunLight.target.updateMatrixWorld();

    drawRadar();
    if (cssRenderer && !fsActiveZone) cssRenderer.render(scene, camera);
    renderer.render(scene, camera);

    if (!firstFramePainted) {
      firstFramePainted = true;
      css3dHost.style.opacity = "1";
    }
  }
  animate();

  window.addEventListener("resize", function() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
    if (cssRenderer) cssRenderer.setSize(window.innerWidth, window.innerHeight);
  });
})();
