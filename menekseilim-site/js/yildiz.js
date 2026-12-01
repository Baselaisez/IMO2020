/* Menekşe İlim: altın Rub'ül-hizb yıldızı (۞), WebGL ile ışın yürütme.
   Yalnızca anasayfa yükler (js/main.js, bölüme yaklaşınca). WebGL yoksa
   ya da hata olursa yerindeki resim (img/hizb-yildiz.webp) kalır.
   Hareket azaltma tercihi açıksa tek kare çizilir, döndürülmez. */
(function () {
  var kutu = document.querySelector("[data-yildiz3d]");
  if (!kutu || kutu.querySelector("canvas")) return;

  var DUR = { yaw: 0.42, pitch: -0.32, spin: 0 };
  var sakin = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var tuval = document.createElement("canvas");
  var gl;
  try {
    gl = tuval.getContext("webgl", { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, powerPreference: "low-power", preserveDrawingBuffer: !!window.__yildizKapak });
  } catch (e) { gl = null; }
  if (!gl) return;

  var KOSE = "attribute vec2 k;void main(){gl_Position=vec4(k,0.0,1.0);}";
  var PARCA = [
    "#ifdef GL_FRAGMENT_PRECISION_HIGH",
    "precision highp float;",
    "#else",
    "precision mediump float;",
    "#endif",
    "uniform vec2 uCoz;uniform mat3 uDon;",
    "float kutu(vec2 p,float b,float r){vec2 d=abs(p)-vec2(b-r);return length(max(d,0.0))+min(max(d.x,d.y),0.0)-r;}",
    "float cubuk(float d2,float z,float h,float r){vec2 w=vec2(d2,abs(z)-h+r);return min(max(w.x,w.y),0.0)+length(max(w,0.0))-r;}",
    "float sahne(vec3 p){",
    " vec2 q=vec2(p.x-p.y,p.x+p.y)*0.70710678;",
    " float kare=min(abs(kutu(p.xy,0.56,0.03)),abs(kutu(q,0.56,0.03)))-0.052;",
    " float halka=abs(length(p.xy)-0.215)-0.044;",
    " float nokta=length(p.xy)-0.075;",
    " float d=cubuk(kare+0.022,p.z,0.055,0.022);",
    " d=min(d,cubuk(halka+0.022,p.z,0.075,0.022));",
    " return min(d,cubuk(nokta+0.022,p.z,0.095,0.022));",
    "}",
    "float harita(vec3 p){return sahne(uDon*p);}",
    "vec3 dik(vec3 p){vec2 e=vec2(0.0012,-0.0012);",
    " return normalize(e.xyy*harita(p+e.xyy)+e.yyx*harita(p+e.yyx)+e.yxy*harita(p+e.yxy)+e.xxx*harita(p+e.xxx));}",
    "vec3 ortam(vec3 r){",
    " vec3 c=mix(vec3(0.012,0.035,0.04),vec3(0.16,0.13,0.09),smoothstep(-0.3,1.0,r.y));",
    " c+=vec3(1.0,0.9,0.72)*pow(max(dot(r,normalize(vec3(-0.5,0.6,0.62))),0.0),14.0)*5.0;",
    " c+=vec3(1.0,0.95,0.85)*smoothstep(0.78,0.97,r.y)*2.2;",
    " c+=vec3(0.9,0.7,0.45)*exp(-abs(r.y-0.05)*10.0)*0.55;",
    " c+=vec3(0.3,0.72,0.68)*pow(max(dot(r,normalize(vec3(0.85,-0.15,-0.5))),0.0),5.0)*0.7;",
    " return c;}",
    "vec3 boya(vec3 p,vec3 n,vec3 rd){",
    " vec3 F0=vec3(1.0,0.72,0.30);",
    " float c=clamp(dot(n,-rd),0.0,1.0);",
    " vec3 F=F0+(1.0-F0)*pow(1.0-c,5.0);",
    " float ao=clamp(harita(p+n*0.06)/0.06,0.3,1.0);",
    " vec3 r=(F*ortam(reflect(rd,n))*ao+F0*0.03)*1.6;",
    " r=(r*(2.51*r+0.03))/(r*(2.43*r+0.59)+0.14);",
    " return pow(clamp(r,0.0,1.0),vec3(0.4545));}",
    "void main(){",
    " vec2 uv=(gl_FragCoord.xy*2.0-uCoz)/uCoz.y;",
    " vec3 ro=vec3(0.0,0.0,2.4);vec3 rd=normalize(vec3(uv*0.40,-1.0));",
    " float px=0.80/uCoz.y;",
    " vec4 son=vec4(0.0);",
    " float b=dot(ro,rd);float h=b*b-dot(ro,ro)+0.81;",
    " if(h>0.0){",
    "  h=sqrt(h);float t=-b-h;float tSon=-b+h;",
    "  float yakin=1e3;float tY=t;bool vurdu=false;",
    "  for(int i=0;i<90;i++){",
    "   float d=harita(ro+rd*t);",
    "   float o=d/(px*t);if(o<yakin){yakin=o;tY=t;}",
    "   if(d<0.0008*t){vurdu=true;break;}",
    "   t+=d*0.9;if(t>tSon)break;}",
    "  if(vurdu){vec3 p=ro+rd*t;son=vec4(boya(p,dik(p),rd),1.0);}",
    "  else if(yakin<1.0){vec3 p=ro+rd*tY;float a=1.0-yakin;son=vec4(boya(p,dik(p),rd)*a,a);}",
    " }",
    " float g=0.16*pow(max(1.0-length(uv),0.0),2.0);",
    " son.rgb+=vec3(0.86,0.78,0.56)*g*(1.0-son.a);son.a+=g*(1.0-son.a);",
    " gl_FragColor=son;",
    "}"
  ].join("\n");

  function golgelendirici(tur, kaynak) {
    var s = gl.createShader(tur);
    gl.shaderSource(s, kaynak);
    gl.compileShader(s);
    return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null;
  }
  var ks = golgelendirici(gl.VERTEX_SHADER, KOSE), ps = golgelendirici(gl.FRAGMENT_SHADER, PARCA);
  if (!ks || !ps) return;
  var prog = gl.createProgram();
  gl.attachShader(prog, ks);
  gl.attachShader(prog, ps);
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;
  gl.useProgram(prog);
  var tampon = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, tampon);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  var konum = gl.getAttribLocation(prog, "k");
  gl.enableVertexAttribArray(konum);
  gl.vertexAttribPointer(konum, 2, gl.FLOAT, false, 0, 0);
  var uCoz = gl.getUniformLocation(prog, "uCoz"), uDon = gl.getUniformLocation(prog, "uDon");

  // Dünyadan nesneye dönüş: Rz(-spin)·Rx(-pitch)·Ry(-yaw), sütun sırasıyla
  function matris(yaw, pitch, spin) {
    var cy = Math.cos(-yaw), sy = Math.sin(-yaw), cx = Math.cos(-pitch), sx = Math.sin(-pitch), cz = Math.cos(-spin), sz = Math.sin(-spin);
    var ry = [[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]];
    var rx = [[1, 0, 0], [0, cx, -sx], [0, sx, cx]];
    var rz = [[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]];
    var carp = function (a, b) {
      var c = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
      for (var i = 0; i < 3; i++) for (var j = 0; j < 3; j++) for (var k = 0; k < 3; k++) c[i][j] += a[i][k] * b[k][j];
      return c;
    };
    var m = carp(carp(rz, rx), ry);
    return new Float32Array([m[0][0], m[1][0], m[2][0], m[0][1], m[1][1], m[2][1], m[0][2], m[1][2], m[2][2]]);
  }

  function boyutla() {
    var oran = Math.min(window.devicePixelRatio || 1, 2);
    var en = Math.max(1, Math.round(kutu.clientWidth * oran));
    if (tuval.width !== en) {
      tuval.width = tuval.height = en;
      gl.viewport(0, 0, en, en);
    }
  }

  var olu = false; // grafik bağlamı kaybolduysa bir daha çizilmez, resim görünür
  function ciz(yaw, pitch, spin) {
    if (olu) return;
    boyutla();
    gl.uniform2f(uCoz, tuval.width, tuval.height);
    gl.uniformMatrix3fv(uDon, false, matris(yaw, pitch, spin));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  tuval.setAttribute("aria-hidden", "true");
  kutu.appendChild(tuval);
  ciz(DUR.yaw, DUR.pitch, DUR.spin);
  if (gl.getError() !== gl.NO_ERROR) { tuval.remove(); return; }
  kutu.classList.add("hazir");

  var calisiyor = false, gorunur = false, gecen = 0, istek = 0, son = 0;
  var hedef = { x: 0, y: 0 }, egim = { x: 0, y: 0 };
  var kaba = window.matchMedia && window.matchMedia("(pointer: coarse)").matches;

  function kare(simdi) {
    istek = 0;
    if (!calisiyor) return;
    istek = requestAnimationFrame(kare);
    if (son && kaba && simdi - son < 32) return; // telefonda saniyede ~30 kare yeter
    gecen += son ? Math.min(simdi - son, 50) / 1000 : 0; // ekran dışındayken zaman akmaz
    son = simdi;
    var t = gecen;
    egim.x += (hedef.x - egim.x) * 0.06;
    egim.y += (hedef.y - egim.y) * 0.06;
    ciz(DUR.yaw + 0.5 * Math.sin(t * 0.42) + egim.x * 0.35,
        DUR.pitch + 0.1 * Math.sin(t * 0.31) + egim.y * 0.25,
        DUR.spin + t * 0.12);
  }
  function durum() {
    var olmali = !olu && gorunur && !document.hidden && !sakin;
    if (olmali && !calisiyor) { calisiyor = true; son = 0; istek = requestAnimationFrame(kare); }
    else if (!olmali && calisiyor) { calisiyor = false; if (istek) cancelAnimationFrame(istek); istek = 0; }
  }

  tuval.addEventListener("webglcontextlost", function (e) {
    e.preventDefault();
    olu = true;
    calisiyor = false;
    if (istek) cancelAnimationFrame(istek);
    istek = 0;
    kutu.classList.remove("hazir");
  });
  if (sakin) {
    window.addEventListener("resize", function () { ciz(DUR.yaw, DUR.pitch, DUR.spin); });
    return;
  }
  if ("IntersectionObserver" in window) {
    new IntersectionObserver(function (g) { gorunur = g[0].isIntersecting; durum(); }).observe(kutu);
  } else { gorunur = true; }
  document.addEventListener("visibilitychange", durum);
  window.addEventListener("pointermove", function (e) {
    if (!calisiyor || e.pointerType === "touch") return;
    hedef.x = (e.clientX / window.innerWidth) * 2 - 1;
    hedef.y = (e.clientY / window.innerHeight) * 2 - 1;
  }, { passive: true });
  durum();
})();
