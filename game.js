(function() {
  var webglHost = document.getElementById("webgl-layer");
  var css3dHost = document.getElementById("css3d-layer");
  if (!webglHost || !css3dHost || typeof THREE === "undefined") return;

  var CDN_BASE = "https://cdn.jsdelivr.net/gh/gangadharshiragar-bot/nature-plaza-3d@main/";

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
  // 1. DUAL RENDERERS (WebGL 3D World + CSS3D 24x7 Live Building Screens)
  // =========================================================================
  var renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  webglHost.appendChild(renderer.domElement);

  // Keep CSS3D hidden until first WebGL frame renders so no floating boxes flash on load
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
  scene.fog = new THREE.FogExp2(0xc4e2f5, 0.0018);

  var camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.2, 850);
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
  scene.add(new THREE.Mesh(new THREE.SphereGeometry(780, 32, 24), skyMat));

  scene.add(new THREE.HemisphereLight(0xdbeafe, 0x365314, 0.95));
  var sunLight = new THREE.DirectionalLight(0xfffbeb, 1.4);
  sunLight.position.set(80, 130, -90);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.width = 2048;
  sunLight.shadow.mapSize.height = 2048;
  sunLight.shadow.camera.left = -110;
  sunLight.shadow.camera.right = 110;
  sunLight.shadow.camera.top = 110;
  sunLight.shadow.camera.bottom = -110;
  scene.add(sunLight);
  scene.add(sunLight.target);

  // =========================================================================
  // 2. 500m x 500m NATURE TERRAIN, WINDING ROAD, RIVER, BRIDGE & MOUNTAINS
  // =========================================================================
  function smoothstep(e0, e1, x) {
    var t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
    return t * t * (3 - 2 * t);
  }
  function getNatureRoadX(z) {
    return Math.sin(z * 0.025) * 14.0;
  }
  function getRiverZ(x) {
    return -135.0 + Math.sin(x * 0.018) * 10.0;
  }
  function getBridgeHeight(x, z) {
    var bx = getNatureRoadX(-135.0);
    if (Math.abs(x - bx) <= 5.5) {
      var dz = Math.abs(z - getRiverZ(bx));
      if (dz <= 22.0) return 0.9 + Math.cos((dz / 22.0) * (Math.PI * 0.5)) * 2.6;
    }
    return -10;
  }
  function getTerrainHeight(x, z) {
    var rz = getRiverZ(x);
    var distRiver = Math.abs(z - rz);
    var edgeDist = Math.max(0, Math.max(Math.abs(x), Math.abs(z)) - 195);
    var mountains = Math.pow(edgeDist * 0.036, 1.55) * 18.0;
    var plazaFlat = smoothstep(75, 45, Math.hypot(x, z));
    var hills = (Math.sin(x * 0.03 + z * 0.025) * 2.0 + Math.cos(x * 0.05 - z * 0.04) * 1.1) * (1.0 - plazaFlat);
    var landH = 0.8 + mountains + hills;

    if (distRiver < 14.0) {
      var bankT = smoothstep(8.5, 14.0, distRiver);
      return -2.0 * (1.0 - bankT) + landH * bankT;
    }
    return landH;
  }
  function getSurfaceHeight(x, z) {
    return Math.max(getTerrainHeight(x, z), getBridgeHeight(x, z));
  }

  var terrainGeo = new THREE.PlaneGeometry(500, 500, 200, 200);
  terrainGeo.rotateX(-Math.PI / 2);
  var posAttr = terrainGeo.attributes.position;
  var colors = new Float32Array(posAttr.count * 3);
  var cGrass = new THREE.Color(0x3f6212);
  var cLush = new THREE.Color(0x4d7c0f);
  var cRoad = new THREE.Color(0x8c7b6b);
  var cShoulder = new THREE.Color(0x6b4e35);
  var cSand = new THREE.Color(0xa89882);
  var cBed = new THREE.Color(0x29322c);
  var cMtn = new THREE.Color(0x57534e);
  var tmpCol = new THREE.Color();

  for (var i = 0; i < posAttr.count; i++) {
    var vx = posAttr.getX(i);
    var vz = posAttr.getZ(i);
    var vy = getTerrainHeight(vx, vz);
    posAttr.setY(i, vy);

    var roadDist = Math.abs(vx - getNatureRoadX(vz));
    var branchNorth = Math.abs(vz - (-25)) < 4.5 && Math.abs(vx) < 32;
    var branchSouth = Math.abs(vz - 22) < 4.5 && Math.abs(vx) < 32;

    if (vy < -0.1) tmpCol.copy(cBed);
    else if (vy < 0.5) tmpCol.copy(cSand).lerp(cGrass, smoothstep(0.0, 0.5, vy));
    else if ((roadDist < 5.5 || branchNorth || branchSouth) && Math.abs(vz) < 225) tmpCol.copy(cRoad);
    else if (roadDist < 7.2 && Math.abs(vz) < 225) tmpCol.copy(cShoulder);
    else if (vy > 8.0) tmpCol.copy(cGrass).lerp(cMtn, smoothstep(8.0, 22.0, vy));
    else tmpCol.copy(cGrass).lerp(cLush, (Math.sin(vx * 0.1) + 1) * 0.5);

    colors[i * 3] = tmpCol.r;
    colors[i * 3 + 1] = tmpCol.g;
    colors[i * 3 + 2] = tmpCol.b;
  }
  terrainGeo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  terrainGeo.computeVertexNormals();
  var terrainMesh = new THREE.Mesh(terrainGeo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92 }));
  terrainMesh.receiveShadow = true;
  scene.add(terrainMesh);

  var riverPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(500, 60),
    new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.15, metalness: 0.4, transparent: true, opacity: 0.88 })
  );
  riverPlane.rotation.x = -Math.PI / 2;
  riverPlane.position.set(0, 0.0, -135.0);
  scene.add(riverPlane);

  (function buildRiverBridge() {
    var bx = getNatureRoadX(-135.0);
    var rz = getRiverZ(bx);
    var bg = new THREE.Group();
    bg.position.set(bx, 0, rz);
    var deckMat = new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.85 });
    var railMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.6 });
    for (var s = 0; s < 26; s++) {
      var t = (s / 25) * 2 - 1;
      var bz = t * 22.0;
      var by = getBridgeHeight(bx, rz + bz) - 0.15;
      var plank = new THREE.Mesh(new THREE.BoxGeometry(10.6, 0.4, 1.8), deckMat);
      plank.position.set(0, by, bz);
      bg.add(plank);
      [-5.0, 5.0].forEach(function(px) {
        var rail = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.9, 1.8), railMat);
        rail.position.set(px, by + 0.6, bz);
        bg.add(rail);
      });
    }
    scene.add(bg);
  })();

  // =========================================================================
  // 3. NATURAL ARCHITECTURAL MATERIALS & FLAT WALL SIGNBOARDS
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
  function makeWoodenSignTex(title, sub) {
    var c = document.createElement("canvas"); c.width = 512; c.height = 128;
    var ctx = c.getContext("2d"); ctx.fillStyle = "#3e2723"; ctx.fillRect(0, 0, 512, 128);
    ctx.strokeStyle = "#d97706"; ctx.lineWidth = 8; ctx.strokeRect(6, 6, 500, 116);
    ctx.fillStyle = "#fef3c7"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.font = "bold 28px Georgia, serif"; ctx.fillText(title, 256, sub ? 48 : 64);
    if (sub) { ctx.fillStyle = "#fcd34d"; ctx.font = "bold 17px Arial, sans-serif"; ctx.fillText(sub, 256, 92); }
    return new THREE.CanvasTexture(c);
  }

  var timberMat = new THREE.MeshStandardMaterial({ map: buildWoodTex(), roughness: 0.82 });
  var stoneMat = new THREE.MeshStandardMaterial({ map: buildStoneTex(), roughness: 0.88 });
  var roofMat = new THREE.MeshStandardMaterial({ map: buildRoofTex(), roughness: 0.78 });

  var screenCutoutMat = new THREE.MeshBasicMaterial({
    color: 0x000000,
    opacity: 0.0,
    transparent: true,
    blending: THREE.NoBlending
  });

  var colliders = [];
  function addCollider(cx, cz, w, d) {
    colliders.push({ minX: cx - w * 0.5, maxX: cx + w * 0.5, minZ: cz - d * 0.5, maxZ: cz + d * 0.5 });
  }
  function addZoneRing(x, z, colorHex) {
    var gy = getSurfaceHeight(x, z) + 0.05;
    var ring = new THREE.Mesh(
      new THREE.RingGeometry(9.7, 10.0, 48),
      new THREE.MeshBasicMaterial({ color: colorHex, side: THREE.DoubleSide, transparent: true, opacity: 0.65 })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(x, gy, z);
    scene.add(ring);
  }

  // =========================================================================
  // 4. 100%-EMBEDDABLE 24x7 YOUTUBE SCREENS ON ALL 3 BUILDINGS (NO BLACK BOX)
  // =========================================================================
  var playlists = {
    theater: [
      { title: "Movie 1: Big Buck Bunny 4K Cinema", id: "aqz-KE-bpKQ" },
      { title: "Movie 2: Sintel Full Fantasy Movie", id: "eRsGyueVLvQ" },
      { title: "Movie 3: Tears of Steel Sci-Fi", id: "R6MlUcmOul8" },
      { title: "Movie 4: Spring Blender Cinema", id: "WhWc3b3KhnY" }
    ],
    news: [
      { title: "Kannada & World News Broadcast 1", id: "EngW7tLk6R8" },
      { title: "24x7 Earth & Nature Live Broadcast 2", id: "LXb3EKWsInQ" },
      { title: "Global News & Documentary Feed 3", id: "eRsGyueVLvQ" },
      { title: "Science & Tech News Feature 4", id: "R6MlUcmOul8" }
    ],
    reels: [
      { title: "Llama Drama Comedy Short #1", id: "SkVqJ1SGeL0" },
      { title: "Gran Dillama Nature Short #2", id: "UXuJ8GJ1nul" },
      { title: "Forest Bunny Short #3", id: "c0-hvjV2A5Y" },
      { title: "4K Wildlife & Waterfall Reel #4", id: "LXb3EKWsInQ" }
    ]
  };

  var zoneState = {
    theater: { idx: 0, paused: false, iframe: null, domEl: null, elapsed: 0 },
    news: { idx: 0, paused: false, iframe: null, domEl: null, elapsed: 0 },
    reels: { idx: 0, paused: false, iframe: null, domEl: null, elapsed: 0 }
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

  // Fetch Live Kannada/India Headlines for the News Building Ticker
  var liveNewsTickerText = "● KANNADA LIVE NEWS 24x7 — ಕರ್ನಾಟಕದ ತಾಜಾ ಸುದ್ದಿಗಳು • ಬೆಂಗಳೂರು ಹಾಗೂ ರಾಜ್ಯದ ನೇರ ವರದಿ • ಹತ್ತಿರ ಬಂದು ಧ್ವನಿ ಕೇಳಿ";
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
    wrapper.style.background = "#1e293b";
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
  // 5. FOUR NATURAL BUILDINGS (SIGNBOARDS FLAT AGAINST WALLS — ZERO CLIPPING)
  // =========================================================================

  // BUILDING 1: FOREST MOVIE THEATER (X = -26, Z = -25)
  (function() {
    var bx = -26, bz = -25, gy = getSurfaceHeight(bx, bz);
    var g = new THREE.Group();
    g.position.set(bx, gy, bz);
    var base = new THREE.Mesh(new THREE.BoxGeometry(16.4, 2.2, 22.4), stoneMat); base.position.y = 1.1; g.add(base);
    var upper = new THREE.Mesh(new THREE.BoxGeometry(16, 10.4, 22), timberMat); upper.position.y = 7.4; upper.castShadow = true; g.add(upper);
    addCollider(bx, bz, 16.4, 22.4);

    var roof = new THREE.Mesh(new THREE.BoxGeometry(18.0, 0.7, 24.0), roofMat); roof.position.y = 12.9; roof.rotation.z = -0.06; g.add(roof);
    var frame = new THREE.Mesh(new THREE.BoxGeometry(0.5, 7.6, 13.6), timberMat); frame.position.set(8.25, 5.4, 0); g.add(frame);

    // No rotation.y needed: BoxGeometry(0.35, 1.5, 13.6) already aligns its 13.6m face along the front wall!
    var sign = new THREE.Mesh(new THREE.BoxGeometry(0.35, 1.5, 13.6), new THREE.MeshBasicMaterial({ map: makeWoodenSignTex("FOREST MOVIE THEATER", "24x7 LIVE MOVIES • 10m SOUND") }));
    sign.position.set(8.25, 10.2, 0); g.add(sign);
    scene.add(g);

    create3DYouTubeScreen("theater", bx + 8.55, gy + 5.4, bz, Math.PI * 0.5, 13.0, 7.0, 640, 360);
    addZoneRing(-13, -25, 0xfbbf24);
  })();

  // BUILDING 2: KANNADA LIVE NEWS LODGE (X = +26, Z = -25)
  (function() {
    var bx = 26, bz = -25, gy = getSurfaceHeight(bx, bz);
    var g = new THREE.Group();
    g.position.set(bx, gy, bz);
    var base = new THREE.Mesh(new THREE.BoxGeometry(16.4, 2.2, 22.4), stoneMat); base.position.y = 1.1; g.add(base);
    var upper = new THREE.Mesh(new THREE.BoxGeometry(16, 10.4, 22), timberMat); upper.position.y = 7.4; upper.castShadow = true; g.add(upper);
    addCollider(bx, bz, 16.4, 22.4);

    var roof = new THREE.Mesh(new THREE.BoxGeometry(18.0, 0.7, 24.0), roofMat); roof.position.y = 12.9; roof.rotation.z = 0.06; g.add(roof);
    var frame = new THREE.Mesh(new THREE.BoxGeometry(0.5, 7.6, 13.6), timberMat); frame.position.set(-8.25, 5.4, 0); g.add(frame);

    var sign = new THREE.Mesh(new THREE.BoxGeometry(0.35, 1.5, 14.0), new THREE.MeshBasicMaterial({ map: makeWoodenSignTex("KANNADA LIVE NEWS", "TV9 • PUBLIC TV • SUVARNA LIVE") }));
    sign.position.set(-8.25, 10.2, 0); g.add(sign);
    scene.add(g);

    create3DYouTubeScreen("news", bx - 8.55, gy + 5.4, bz, -Math.PI * 0.5, 13.0, 7.0, 640, 360);
    addZoneRing(13, -25, 0xef4444);
  })();

  // BUILDING 3: NATURE REELS & SHORTS PAVILION (X = -26, Z = +22)
  (function() {
    var bx = -26, bz = 22, gy = getSurfaceHeight(bx, bz);
    var g = new THREE.Group();
    g.position.set(bx, gy, bz);
    var base = new THREE.Mesh(new THREE.BoxGeometry(15.4, 2.0, 18.4), stoneMat); base.position.y = 1.0; g.add(base);
    var upper = new THREE.Mesh(new THREE.BoxGeometry(15, 11.6, 18), timberMat); upper.position.y = 7.8; upper.castShadow = true; g.add(upper);
    addCollider(bx, bz, 15.4, 18.4);

    var roof = new THREE.Mesh(new THREE.BoxGeometry(17.0, 0.7, 20.0), roofMat); roof.position.y = 13.8; roof.rotation.z = -0.06; g.add(roof);
    var frame = new THREE.Mesh(new THREE.BoxGeometry(0.5, 9.0, 5.8), timberMat); frame.position.set(7.75, 5.5, 0); g.add(frame);

    var sign = new THREE.Mesh(new THREE.BoxGeometry(0.35, 1.5, 13.0), new THREE.MeshBasicMaterial({ map: makeWoodenSignTex("NATURE REELS & SHORTS", "24x7 LIVE REELS • 10m SOUND") }));
    sign.position.set(7.75, 11.0, 0); g.add(sign);
    scene.add(g);

    create3DYouTubeScreen("reels", bx + 8.05, gy + 5.5, bz, Math.PI * 0.5, 5.2, 8.4, 360, 580);
    addZoneRing(-13, 22, 0xa3e635);
  })();

  // BUILDING 4: VILLAGE NATURE MART SHOPPING SHOP (X = +26, Z = +22)
  (function() {
    var bx = 26, bz = 22, gy = getSurfaceHeight(bx, bz);
    var g = new THREE.Group();
    g.position.set(bx, gy, bz);
    var base = new THREE.Mesh(new THREE.BoxGeometry(15.4, 2.0, 18.4), stoneMat); base.position.y = 1.0; g.add(base);
    var upper = new THREE.Mesh(new THREE.BoxGeometry(15, 8.6, 18), timberMat); upper.position.y = 6.3; upper.castShadow = true; g.add(upper);
    addCollider(bx, bz, 15.4, 18.4);

    var roof = new THREE.Mesh(new THREE.BoxGeometry(17.0, 0.7, 20.0), roofMat); roof.position.y = 10.8; roof.rotation.z = 0.06; g.add(roof);
    var glass = new THREE.Mesh(
      new THREE.BoxGeometry(0.3, 4.8, 13.5),
      new THREE.MeshStandardMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.42, roughness: 0.1, metalness: 0.7 })
    );
    glass.position.set(-7.6, 3.0, 0); g.add(glass);

    var sign = new THREE.Mesh(new THREE.BoxGeometry(0.35, 1.7, 14.2), new THREE.MeshBasicMaterial({ map: makeWoodenSignTex("VILLAGE NATURE MART", "ALL PRODUCTS • REAL BUY") }));
    sign.position.set(-7.75, 8.6, 0); g.add(sign);
    scene.add(g);

    addZoneRing(13, 22, 0x22c55e);
  })();

  // =========================================================================
  // 6. 500m FOREST TREES, GLB 3D ANIMALS/HOUSES & STRICTLY 5 HIDDEN BOXES
  // =========================================================================
  var barkMat = new THREE.MeshStandardMaterial({ color: 0x4a3525, roughness: 0.94 });
  var leafMat = new THREE.MeshStandardMaterial({ color: 0x2d5a27, roughness: 0.8 });

  for (var ti = 0; ti < 180; ti++) {
    var tx = (Math.random() - 0.5) * 440;
    var tz = (Math.random() - 0.5) * 440;
    if (Math.abs(tx) < 42 && Math.abs(tz) < 45) continue;
    if (Math.abs(tx - getNatureRoadX(tz)) < 9.0) continue;
    if (Math.abs(tz - getRiverZ(tx)) < 16.0) continue;

    var ty = getTerrainHeight(tx, tz);
    var tg = new THREE.Group();
    tg.position.set(tx, ty - 0.1, tz);
    var trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.42, 4.2, 6), barkMat);
    trunk.position.y = 2.1; tg.add(trunk);
    var crown = new THREE.Mesh(new THREE.DodecahedronGeometry(2.6, 1), leafMat);
    crown.position.y = 5.0; tg.add(crown);
    scene.add(tg);
  }

  var roamingAnimals = [];
  function spawnFallbackAnimal(x, z, colorHex, scale) {
    var g = new THREE.Group();
    g.position.set(x, getSurfaceHeight(x, z), z);
    g.scale.set(scale, scale, scale);
    var mat = new THREE.MeshStandardMaterial({ color: colorHex });
    var body = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.3, 1.1, 8), mat);
    body.rotation.x = Math.PI / 2; body.position.y = 0.85; g.add(body);
    var head = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), mat);
    head.position.set(0, 1.35, 0.65); g.add(head);
    scene.add(g);
    roamingAnimals.push({ mesh: g, speed: 1.0, phase: Math.random() * 10 });
  }

  if (typeof THREE.GLTFLoader !== "undefined") {
    var gltfLoader = new THREE.GLTFLoader();
    var glbItems = [
      { file: "horse.glb", x: -16, z: -48, scale: 1.2, animal: true, fallbackColor: 0x5c3317 },
      { file: "cow.glb", x: 16, z: -48, scale: 1.2, animal: true, fallbackColor: 0xf8fafc },
      { file: "zebra.glb", x: -18, z: 48, scale: 1.2, animal: true, fallbackColor: 0x334155 },
      { file: "townhouse.glb", x: -32, z: -65, scale: 2.5, animal: false, fallbackColor: 0x8c4a38 }
    ];
    glbItems.forEach(function(item) {
      gltfLoader.load(
        CDN_BASE + item.file,
        function(gltf) {
          var model = gltf.scene;
          model.position.set(item.x, getSurfaceHeight(item.x, item.z), item.z);
          model.scale.set(item.scale, item.scale, item.scale);
          scene.add(model);
          if (item.animal) roamingAnimals.push({ mesh: model, speed: 1.1, phase: Math.random() * 10 });
        },
        undefined,
        function() {
          if (item.animal) spawnFallbackAnimal(item.x, item.z, item.fallbackColor, 1.2);
        }
      );
    });
  } else {
    spawnFallbackAnimal(-16, -48, 0x5c3317, 1.2);
    spawnFallbackAnimal(16, -48, 0xf8fafc, 1.2);
  }

  // Strictly 5 Hidden Boxes Across the Entire 500m x 500m Map
  var fiveLowBudgetDeals = [
    { name: "USB Flexible LED Reading Light", price: "Rs. 99", store: "Flipkart Low-Budget Deal", url: "https://www.flipkart.com/search?q=usb+led+light+under+100" },
    { name: "Foldable Mobile Stand Holder", price: "Rs. 129", store: "Amazon.in Budget Pick", url: "https://www.amazon.in/s?k=mobile+stand+under+150" },
    { name: "Wired Bass Earphones with Mic", price: "Rs. 179", store: "Amazon.in Under Rs.199", url: "https://www.amazon.in/s?k=wired+earphones+under+200" },
    { name: "Mini Gorilla Tripod for Mobile", price: "Rs. 199", store: "Flipkart Trending Deal", url: "https://www.flipkart.com/search?q=mini+tripod+under+200" },
    { name: "Digital LED Sports Wrist Watch", price: "Rs. 189", store: "Amazon.in Budget Fashion", url: "https://www.amazon.in/s?k=led+digital+watch+under+200" }
  ];

  var fiveBoxCoords = [
    [getNatureRoadX(36) - 2.0, 36],
    [getNatureRoadX(0) + 2.2, 0],
    [getNatureRoadX(-38) - 2.0, -38],
    [getNatureRoadX(-85) + 2.2, -85],
    [getNatureRoadX(-160) - 2.0, -160]
  ];

  var hiddenBoxes = [];
  var woodBoxMat = new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.45 });
  var goldBandMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.8, roughness: 0.2 });

  fiveBoxCoords.forEach(function(pt, idx) {
    var by = getSurfaceHeight(pt[0], pt[1]) + 0.55;
    var g = new THREE.Group();
    g.position.set(pt[0], by, pt[1]);
    var cube = new THREE.Mesh(new THREE.BoxGeometry(1.05, 1.05, 1.05), woodBoxMat);
    g.add(cube);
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
  // 7. NEAR-JOYSTICK CONTROLS (PAUSE, SKIP +10s, CHANGE, FULL SCREEN)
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
      sendYTCommand(activeSt.iframe, "setVolume", [90]);
      if (!activeSt.paused) sendYTCommand(activeSt.iframe, "playVideo");
    }
    syncPauseLabel();
    joyMediaPad.classList.add("visible");
  }

  jmPauseBtn.addEventListener("click", function() {
    if (currentZone === "none") return;
    var st = zoneState[currentZone];
    if (st.paused) {
      st.paused = false;
      sendYTCommand(st.iframe, "playVideo");
    } else {
      st.paused = true;
      sendYTCommand(st.iframe, "pauseVideo");
    }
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
    boxObj.cooldown = 30.0;
    boxObj.group.visible = false;
    var d = boxObj.deal;
    productModalTitle.textContent = "Hidden Box Opened! (Low-Budget Deal)";
    productModalList.innerHTML =
      "<div class='shop-item'><div><div class='shop-item-name'>" + d.name + "</div>" +
      "<div class='shop-item-price'>" + d.price + "</div><div class='shop-item-store'>" + d.store + "</div></div>" +
      "<a class='buy-now-btn' href='" + d.url + "' rel='noopener noreferrer' target='_blank'>Buy Now</a></div>";
    productModal.classList.add("open");
  }

  function openShoppingStoreModal() {
    productModalTitle.textContent = "Village Nature Mart (All Products)";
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
  // 8. ANYTIME LIVE FAMILY / FRIENDS MULTIPLAYER + VOICE + 3M MEET TELEPORT
  // =========================================================================
  var myId = "u_" + Math.random().toString(36).substr(2, 9);
  var myDisplayName = "Friend";
  var familyRoomCode = "FAMILY101";
  var TOPIC_PREFIX = "", PLAYER_TOPIC = "", EVENT_TOPIC = "";
  var mqttClient = null, myPeer = null, outgoingAudioStream = null, isMicMuted = false;
  var remotePlayers = {}, activeCalls = {};
  var friendsDrawer = document.getElementById("friends-drawer");

  function createNameBadge(name) {
    var c = document.createElement("canvas"); c.width = 512; c.height = 128;
    var ctx = c.getContext("2d"); ctx.fillStyle = "rgba(15, 23, 42, 0.88)";
    ctx.beginPath(); ctx.roundRect(32, 16, 448, 96, 42); ctx.fill();
    ctx.strokeStyle = "#38bdf8"; ctx.lineWidth = 6; ctx.stroke();
    ctx.fillStyle = "#ffffff"; ctx.font = "bold 40px Arial, sans-serif";
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(name, 256, 64);
    var sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthTest: false }));
    sp.scale.set(2.2, 0.55, 1); sp.position.set(0, 2.35, 0);
    return sp;
  }

  function buildFriendAvatar(name) {
    var g = new THREE.Group();
    var shirtMat = new THREE.MeshStandardMaterial({ color: 0x2563eb });
    var skinMat = new THREE.MeshStandardMaterial({ color: 0xc2834c });
    var torso = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.19, 0.68, 10), shirtMat); torso.position.y = 1.16; g.add(torso);
    var head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 12), skinMat); head.position.y = 1.66; g.add(head);
    var ring = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.72, 24), new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.06; g.add(ring);
    g.add(createNameBadge(name));
    scene.add(g);
    return g;
  }

  function updateOnlineBadge() {
    var el = document.getElementById("online-count-text");
    if (el) el.textContent = "Friends (" + (1 + Object.keys(remotePlayers).length) + ")";
  }

  function teleportNearFriend(pid) {
    var rp = remotePlayers[pid];
    if (!rp) { showToast("Friend went offline."); return; }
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
    document.getElementById("drawer-room-title").textContent = "Live Friends (" + familyRoomCode + ")";
    var pids = Object.keys(remotePlayers);
    var html = "<div class='friend-row'><div><div class='friend-name'>" + myDisplayName + " (You)</div><div class='friend-dist'>Online Now</div></div></div>";
    if (pids.length === 0) {
      html += "<div style='font-size:12px;color:#cbd5e1;padding:10px;text-align:center;'>Share link with family/friends using room code <b>" + familyRoomCode + "</b> to meet &amp; talk live!</div>";
    } else {
      for (var i = 0; i < pids.length; i++) {
        var pid = pids[i], rp = remotePlayers[pid];
        var d = Math.round(Math.hypot(playerPos.x - rp.mesh.position.x, playerPos.z - rp.mesh.position.z));
        html += "<div class='friend-row'><div><div class='friend-name'>" + rp.name + "</div><div class='friend-dist'>" + d + " m away</div></div>" +
                "<button class='meet-btn' data-pid='" + pid + "' type='button'>Meet</button></div>";
      }
    }
    listEl.innerHTML = html;
    var btns = listEl.querySelectorAll(".meet-btn");
    for (var b = 0; b < btns.length; b++) {
      btns[b].addEventListener("click", function() { teleportNearFriend(this.getAttribute("data-pid")); });
    }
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
    TOPIC_PREFIX = "animalsbazar/natureplaza500/v1/" + familyRoomCode + "/";
    PLAYER_TOPIC = TOPIC_PREFIX + "players/" + myId;
    EVENT_TOPIC = TOPIC_PREFIX + "events";

    if (typeof Peer !== "undefined") {
      myPeer = new Peer("np500_" + familyRoomCode + "_" + myId, {
        config: { iceServers: [{ urls: "stun:stun.l.google.com:19302" }, { urls: "turn:openrelay.metered.ca:80", username: "openrelayproject", credential: "openrelayproject" }] }
      });
      myPeer.on("call", function(call) {
        var cPid = call.peer.replace("np500_" + familyRoomCode + "_", "");
        activeCalls[cPid] = call; call.answer(outgoingAudioStream || undefined);
        call.on("stream", function(s) { attachVoiceStream(cPid, s); });
      });
    }

    if (typeof mqtt !== "undefined") {
      mqttClient = mqtt.connect("wss://broker.emqx.io:8084/mqtt", {
        clientId: "np500_" + myId, clean: true, keepalive: 15,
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
        if (topic === EVENT_TOPIC) { if (data.type === "hello" && data.from !== myId) publishMyState(); return; }
        var pid = topic.replace(TOPIC_PREFIX + "players/", "");
        if (!pid || pid === myId) return;
        if (data.offline) { removeRemotePlayer(pid); return; }

        var rp = remotePlayers[pid];
        if (!rp) {
          rp = { name: data.name || "Friend", mesh: buildFriendAvatar(data.name || "Friend"), targetPos: new THREE.Vector3(data.x, data.y, data.z), targetYaw: data.yaw || 0, audioEl: null, lastSeen: Date.now() };
          rp.mesh.position.set(data.x, data.y, data.z);
          remotePlayers[pid] = rp; updateOnlineBadge();
          showToast(rp.name + " joined! Tap Friends -> Meet");
        }
        rp.targetPos.set(data.x, data.y, data.z); rp.targetYaw = data.yaw || 0; rp.lastSeen = Date.now();
        if (myPeer && !myPeer.destroyed && outgoingAudioStream && !activeCalls[pid] && myId > pid) {
          try {
            var call = myPeer.call("np500_" + familyRoomCode + "_" + pid, outgoingAudioStream);
            if (call) { activeCalls[pid] = call; call.on("stream", function(s) { attachVoiceStream(pid, s); }); }
          } catch (e) {}
        }
      });
    }
  }

  function publishMyState() {
    if (!mqttClient || !mqttClient.connected) return;
    mqttClient.publish(PLAYER_TOPIC, JSON.stringify({
      name: myDisplayName,
      x: Number(playerPos.x.toFixed(2)),
      y: Number(getSurfaceHeight(playerPos.x, playerPos.z).toFixed(2)),
      z: Number(playerPos.z.toFixed(2)),
      yaw: Number((camYaw + Math.PI).toFixed(2))
    }));
  }

  document.getElementById("invite-btn").addEventListener("click", function() {
    var shareUrl = window.location.origin + window.location.pathname + "?family=" + encodeURIComponent(familyRoomCode);
    if (navigator.share) navigator.share({ title: "Join 500m Nature Plaza", text: "Join live in 3D! Room: " + familyRoomCode, url: shareUrl }).catch(function() {});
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
  // 9. PLAYER CONTROLS, COLLISIONS, RADAR & 60FPS LOOP
  // =========================================================================
  var playerPos = new THREE.Vector3(0, getSurfaceHeight(0, 48) + 1.72, 48);
  var playerVelY = 0, isGrounded = true, camYaw = 0, camPitch = 0;
  var joyVec = { x: 0, y: 0 }, joyTouchId = null, lookTouchId = null, lastLook = { x: 0, y: 0 };
  var isMouseLooking = false, keys = {}, isSprinting = false;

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

  var sprintBtn = document.getElementById("btn-sprint");
  sprintBtn.addEventListener("touchstart", function(e) { e.preventDefault(); isSprinting = true; }, { passive: false });
  sprintBtn.addEventListener("touchend", function() { isSprinting = false; });
  sprintBtn.addEventListener("mousedown", function() { isSprinting = true; });
  sprintBtn.addEventListener("mouseup", function() { isSprinting = false; });

  var jumpBtn = document.getElementById("btn-jump");
  function doJump() { if (isGrounded) { playerVelY = 7.6; isGrounded = false; } }
  jumpBtn.addEventListener("touchstart", function(e) { e.preventDefault(); doJump(); }, { passive: false });
  jumpBtn.addEventListener("mousedown", doJump);

  document.getElementById("enter-world-btn").addEventListener("click", function() {
    var rn = (document.getElementById("player-name-input").value || "").trim();
    var rc = (document.getElementById("family-code-input").value || "").trim().replace(/[^a-zA-Z0-9_-]/g, "").toUpperCase();
    myDisplayName = rn || ("Friend-" + Math.floor(10 + Math.random() * 89));
    familyRoomCode = rc || "FAMILY101";

    document.getElementById("join-overlay").classList.add("hidden");
    document.getElementById("radar-wrap").style.display = "block";
    document.getElementById("zone-status").style.display = "block";
    document.getElementById("top-right-hud").style.display = "flex";

    ["theater", "news", "reels"].forEach(function(z) {
      var st = zoneState[z];
      if (st.iframe) sendYTCommand(st.iframe, "playVideo");
    });

    if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
      navigator.mediaDevices.getUserMedia({ audio: true, video: false })
        .then(function(stream) { outgoingAudioStream = stream; document.getElementById("mic-btn").classList.add("active"); initMultiplayerAndVoice(); })
        .catch(function() { document.getElementById("mic-text").textContent = "Listen Only"; initMultiplayerAndVoice(); });
    } else { initMultiplayerAndVoice(); }
  });

  var openBoxBtn = document.getElementById("open-box-btn"), nearestBox = null;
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
    var sc = 0.9;
    rCtx.fillStyle = "#b45309"; rCtx.fillRect((-26 - playerPos.x) * sc - 6, (-25 - playerPos.z) * sc - 8, 12, 16);
    rCtx.fillStyle = "#dc2626"; rCtx.fillRect((26 - playerPos.x) * sc - 6, (-25 - playerPos.z) * sc - 8, 12, 16);
    rCtx.fillStyle = "#65a30d"; rCtx.fillRect((-26 - playerPos.x) * sc - 6, (22 - playerPos.z) * sc - 7, 12, 14);
    rCtx.fillStyle = "#059669"; rCtx.fillRect((26 - playerPos.x) * sc - 6, (22 - playerPos.z) * sc - 7, 12, 14);
    hiddenBoxes.forEach(function(hb) {
      if (hb.cooldown <= 0) { rCtx.fillStyle = "#facc15"; rCtx.fillRect((hb.x - playerPos.x) * sc - 3, (hb.z - playerPos.z) * sc - 3, 6, 6); }
    });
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

    var mf = -joyVec.y + (keys["w"] || keys["arrowup"] ? 1 : 0) - (keys["s"] || keys["arrowdown"] ? 1 : 0);
    var mr = joyVec.x + (keys["d"] || keys["arrowright"] ? 1 : 0) - (keys["a"] || keys["arrowleft"] ? 1 : 0);
    var len = Math.sqrt(mf * mf + mr * mr); if (len > 1) { mf /= len; mr /= len; }

    var speed = (isSprinting || keys["shift"]) ? 15.0 : 9.0;
    var nx = Math.max(-240, Math.min(240, playerPos.x + (-Math.sin(camYaw) * mf + Math.cos(camYaw) * mr) * speed * dt));
    var nz = Math.max(-240, Math.min(240, playerPos.z + (-Math.cos(camYaw) * mf - Math.sin(camYaw) * mr) * speed * dt));
    if (getSurfaceHeight(nx, nz) > -0.25) {
      playerPos.x = nx; playerPos.z = nz; resolveCollisions(playerPos);
    }

    var groundEye = getSurfaceHeight(playerPos.x, playerPos.z) + 1.72;
    if (!isGrounded) {
      playerVelY -= 19.5 * dt; playerPos.y += playerVelY * dt;
      if (playerPos.y <= groundEye) { playerPos.y = groundEye; playerVelY = 0; isGrounded = true; }
    } else {
      playerPos.y += (groundEye + (len > 0.05 ? Math.sin(t * 11.0) * 0.05 : 0) - playerPos.y) * 0.22;
    }

    camera.position.copy(playerPos); camera.rotation.y = camYaw; camera.rotation.x = camPitch;

    var dTheater = Math.hypot(playerPos.x - (-13), playerPos.z - (-25));
    var dNews = Math.hypot(playerPos.x - 13, playerPos.z - (-25));
    var dReels = Math.hypot(playerPos.x - (-13), playerPos.z - 22);
    var dShop = Math.hypot(playerPos.x - 13, playerPos.z - 22);

    if (dTheater <= 10.0) {
      setActiveZone("theater");
      zoneStatusEl.textContent = "Forest Theater (" + dTheater.toFixed(1) + "m) — Use Buttons Near Joystick";
    } else if (dNews <= 10.0) {
      setActiveZone("news");
      zoneStatusEl.textContent = "Kannada Live News (" + dNews.toFixed(1) + "m) — Use Buttons Near Joystick";
    } else if (dReels <= 10.0) {
      setActiveZone("reels");
      zoneStatusEl.textContent = "Nature Reels (" + dReels.toFixed(1) + "m) — Use Buttons Near Joystick";
    } else {
      setActiveZone("none");
      zoneStatusEl.textContent = dShop <= 10.0 ? "Inside Village Nature Mart!" : "500m Nature Plaza — Walk Near Screens, Mart or 5 Boxes";
    }

    if (dShop <= 10.0) {
      if (!shopAutoOpened) { shopAutoOpened = true; openShoppingStoreModal(); }
    } else { shopAutoOpened = false; }

    nearestBox = null; var minBoxD = 3.5;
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
      if (Math.hypot(an.mesh.position.x, an.mesh.position.z) > 110) an.mesh.rotation.y += Math.PI * 0.7;
      an.mesh.position.y = getSurfaceHeight(an.mesh.position.x, an.mesh.position.z);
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

    sunLight.position.set(playerPos.x + 80, 130, playerPos.z - 90);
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
