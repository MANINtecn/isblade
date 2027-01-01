/* Placas das lojas de Dion ACESAS e com MOVIMENTO (dono, 01/01/2027: "as lojas estao muito apagadas"; aprovou a previa acesa e pediu cada placa contando o que a loja faz:
   martelo de luz batendo na bigorna, espadas se chocando, a pocao com o liquido mexendo e trocando de veneno para vida "e assim por diante").
   A arte e a do L2 (materiais interior_B_fsign01..06 = fachada, interior_B_sign01..06 = penduradas): a textura nao e trocada, a luz entra por cima.
   assets/fx/placas/<nome>.webp (tools/dion/placas_luz.py): R = emblema, G = plaqueta do nome, B = a peca que se mexe, na pose de repouso.
   As contas do desenho sao em pixels da fachada (256 x 256, y para baixo); AJ leva para a pendurada (escala x, escala y, desloc. x, desloc. y: saida do placas_luz.py).
   Custo: 1 textura pequena por placa e UMA chamada de desenho para os halos e faiscas da cidade inteira; tudo anima na placa de video. */
window.PlacasDion = (function(){
  var C = {}, U = { uPlT: { value: 0 }, uPlN: { value: 1 }, uPlM: { value: null } };
  /* cor da loja e duracao do ciclo (s). A batida acontece em 68% do ciclo (as faiscas usam a mesma conta) */
  var T = { 1: { cor: 0xff6a1e, cic: 1.9 }, 2: { cor: 0x43e89a, cic: 4.2 }, 3: { cor: 0x4fdc4a, cic: 6 }, 4: { cor: 0xffc061, cic: 2.8 }, 5: { cor: 0xa46bff, cic: 3.8 }, 6: { cor: 0xff7a2c, cic: 2.4 } };
  var AJ = { 1: [.7734, .7891, -34, 42], 2: [1, 1.0156, -64, 60], 3: [1, 1.0156, -64, 32], 4: [.8594, .8359, -46, 38], 5: [1.0391, 1.0156, -72, 26], 6: [.7734, .7891, -36, 42] };
  function uvDe(n, pend){ var a = pend ? AJ[n] : [1, 1, 0, 0], w = pend ? 128 : 256; return [a[0] / w, a[1] / 256, a[2] / w, a[3] / 256]; }      /* uv = pixel * xy + zw */
  function cicloDe(n, pend){ return n * .37 + (pend ? .45 : 0); }                                                                    /* cada placa num tempo */
  var BASE = 'float plH(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }\n' +
    'float plV(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(plH(i), plH(i + vec2(1.0, 0.0)), f.x), mix(plH(i + vec2(0.0, 1.0)), plH(i + vec2(1.0, 1.0)), f.x), f.y); }\n' +
    'vec3 plA(vec2 q){ return texture2D(uPlL, q * uPlE.xy + uPlE.zw).rgb; }\n' +
    'vec2 plR(vec2 q, vec2 c, float a){ vec2 d = q - c; float s = sin(a), k = cos(a); return vec2(d.x * k + d.y * s, d.y * k - d.x * s) + c; }\n' +      /* le a peca girada "a" no sentido do relogio em volta de c */
    'float plG(float t){ return smoothstep(0.06, 0.52, t) * (1.0 - pow(clamp((t - 0.6) / 0.08, 0.0, 1.0), 2.0)) + 0.13 * sin(clamp((t - 0.68) / 0.15, 0.0, 1.0) * 3.1416); }\n' +      /* ergue, segura, desce rapido e quica */
    'float plB(float t, float c){ return step(0.68, t) * exp(-(t - 0.68) * c * 4.5) + step(t, 0.3) * exp(-(t + 0.32) * c * 4.5); }\n' +      /* clarao da batida */
    'float plD2(vec2 d){ return exp(-dot(d, d)); }\n';
  var MOV = {
    1: 'float g = plG(t) * ERG, f = plB(t, CIC); vec2 c = vec2(171.0, 86.0);\n' +                                                     /* martelo de luz na bigorna */
       'float m = plA(plR(q, c, g)).b, r = plA(plR(q, c, plG(t - 0.035) * ERG)).b * step(0.58, t) * step(t, 0.72);\n' +
       'float est = (1.0 - smoothstep(126.0, 130.0, q.x)) * (1.0 - smoothstep(88.0, 92.0, q.y)), mar = smoothstep(132.0, 138.0, q.x) * (1.0 - smoothstep(90.0, 95.0, q.y));\n' +
       'x = l.r * d * uPlC * (0.5 + 1.5 * f * plD2((q - vec2(118.0, 104.0)) / 42.0)) * (1.0 - 0.75 * mar) * (1.0 - est) + l.r * est * vec3(1.0, 0.75, 0.35) * f * 1.6;\n' +
       'x += (m * 1.25 + r * 0.35) * mix(uPlC, vec3(1.0, 0.9, 0.7), 0.55) + vec3(1.0, 0.8, 0.45) * f * plD2((q - vec2(117.0, 97.0)) / vec2(17.0, 7.0)) * 1.3;',
    2: 'float a = sin((uPlT + uPlP) * 2.2) * 0.26, f = plB(t, CIC * 0.45), s = 166.0 - 150.0 * smoothstep(0.2, 0.68, t);\n' +              /* a argola balanca, a luz sobe e a fechadura destrava */
       'float an = smoothstep(108.0, 114.0, q.y), m = plA(plR(q, vec2(127.0, 108.0), a)).b, lz = plD2(vec2((q.y - s) / 9.0, 0.0)) * smoothstep(0.18, 0.26, t) * step(t, 0.7);\n' +
       'float bu = clamp(plD2((q - vec2(127.0, 60.0)) / vec2(7.0, 8.0)) * 1.3 + plD2((q - vec2(127.0, 76.0)) / vec2(4.0, 9.0)), 0.0, 1.0);\n' +
       'x = l.r * d * uPlC * (0.55 + 1.5 * lz + 0.8 * f) * (1.0 - 0.9 * l.b * an) + m * uPlC * (0.85 + 1.2 * lz) + bu * mix(uPlC, vec3(1.0), 0.45) * (0.22 + 0.1 * sin(uPlT * 2.0) + 1.5 * f) * (1.0 - l.r);',
    3: 'float nv = 99.0 + 5.0 * sin(uPlT * 0.8) + 2.4 * sin(q.x * 0.13 + uPlT * 2.9) + 1.3 * sin(q.x * 0.27 - uPlT * 4.1), liq = smoothstep(nv - 1.0, nv + 1.0, q.y);\n' +      /* liquido que balanca, com bolhas e pulso */
       'vec2 w = plR(q, vec2(126.0, 122.0), 0.16 * sin(uPlT * 1.1)) + 3.4 * vec2(sin(q.y * 0.14 + uPlT * 2.0), cos(q.x * 0.12 + uPlT * 1.6)); float es = plA(w).r;\n' +
       'float b0 = fract(uPlT / 1.25), pu = exp(-pow(b0 / 0.09, 2.0)) + 0.65 * exp(-pow((b0 - 0.24) / 0.09, 2.0));\n' +
       'vec2 bq = vec2(q.x / 9.0, 0.0), bi = floor(bq); float bh = plH(vec2(bi.x, 3.0)); bq = vec2(fract(bq.x) - 0.5 - 0.22 * sin(uPlT * 2.0 + bh * 9.0), fract(q.y / 24.0 + uPlT * (0.35 + 0.4 * bh) + bh) - 0.5); bq.y *= 24.0 / 9.0;\n' +
       'float bo = smoothstep(0.24, 0.17, length(bq)) - 0.6 * smoothstep(0.17, 0.08, length(bq));\n' +
       'vec3 lc = uPlM * (0.2 + 1.05 * es + 0.5 * pu) * (0.75 + 0.5 * plV(w * 0.07 + uPlT * 0.3)) + uPlM * bo * 0.7 + mix(uPlM, vec3(1.0), 0.5) * plD2(vec2((q.y - nv) / 1.9, 0.0)) * 0.8;\n' +
       'float fora = step(138.0, abs(q.x - 128.0) + 110.0) * step(q.y, 110.0) * step(q.x, 300.0);\n' +
       'x = l.b * mix(uPlM * 0.07, lc * 0.68, liq) + l.r * (1.0 - l.b) * d * mix(mix(vec3(0.55, 0.7, 0.85), uPlM, 0.35 + 0.3 * pu) * 0.5, vec3(1.0, 0.78, 0.35) * (0.55 + 0.45 * sin(uPlT * 2.3 + q.x)), fora);',
    4: 'float g = plG(t), h = plG(t - 0.03), f = plB(t, CIC); vec2 c = vec2(95.1, 75.0), e = vec2(255.4 - q.x, q.y), s = vec2(0.0, mix(9.0, -6.0, PND));\n' +                              /* duas espadas de luz abrem e se chocam */
       'float bd = mix(1.0 - smoothstep(163.0, 164.5, q.y), smoothstep(51.0, 52.5, q.y), PND), m = plA(plR(q + s * g, c, g * 0.32)).b * bd, n = plA(plR(e + s * g, c, g * 0.32)).b * bd, k = step(0.6, t) * step(t, 0.72), r = (plA(plR(q + s * h, c, h * 0.32)).b + plA(plR(e + s * h, c, h * 0.32)).b) * k * bd;\n' +
       'float esc = plD2((q - vec2(128.0, 110.0)) / 44.0);\n' +
       'x = l.r * d * mix(vec3(0.55, 0.62, 0.75), uPlC, 0.45) * (0.2 + 0.22 * esc + 1.1 * f * esc) * (1.0 - mix(0.95, 0.7, step(80.0, q.y)) * max(l.b, plA(e).b));\n' +
       'x += m * mix(uPlC, vec3(1.0), 0.25) + n * mix(vec3(0.45, 0.75, 1.0), vec3(1.0), 0.25) + r * vec3(0.8, 0.7, 0.5) * 0.35 + vec3(1.0, 0.9, 0.7) * f * (plD2((q - vec2(127.7, 116.0)) / 11.0) * 1.6 + plD2((q - vec2(127.7, 116.0)) / vec2(36.0, 2.5)) + plD2((q - vec2(127.7, 116.0)) / vec2(2.5, 30.0)));',
    5: 'float g = plG(t), f = plB(t, CIC); vec2 w = PND > 0.5 ? plR(q, vec2(111.0, 134.0), g * 0.15) : q - vec2(0.555, -0.832) * g * 9.0; float bd = mix(1.0 - smoothstep(163.0, 164.5, q.y), 1.0, PND), m = plA(w).b * bd;\n' +      /* a luz percorre a lua e a espada desce; na pendurada ela gira na lua, porque subir poria o cabo em cima do nome */
       'vec2 v = q - vec2(133.0, 98.0); float an = fract(atan(v.y, v.x) / 6.2832 + 0.12), on = fract((uPlT + uPlP) / CIC * 1.0) * 1.5 - 0.25, lz = plD2(vec2((an - on) * 5.0, 0.0));\n' +
       'x = l.r * bd * (1.0 - 0.96 * l.b) * d * uPlC * (0.5 + 1.5 * lz + 0.9 * f) + m * mix(uPlC, vec3(0.9, 0.92, 1.0), 0.6) * (0.85 + 0.9 * f) + mix(uPlC, vec3(1.0), 0.5) * f * (plD2((q - vec2(111.0, 126.0)) / 9.0) * 1.5 + plD2((q - vec2(111.0, 126.0)) / vec2(30.0, 2.2)) * 0.8);',
    6: 'float g = plG(t) * 0.3, f = plB(t, CIC), ld = step(q.x, 128.0); vec2 e = vec2(mix(256.0 - q.x, q.x, ld), q.y);\n' +                /* as asas batem, a lamina pega fogo, a luz corre no losango */
       'float m = plA(plR(e, vec2(124.0, 121.0), g)).b * step(e.x, 125.0);\n' +
       'float ch = plV(vec2(q.x * 0.16, q.y * 0.075 + uPlT * 2.1)) * 0.7 + plV(vec2(q.x * 0.34, q.y * 0.16 + uPlT * 4.2)) * 0.4, lam = plD2(vec2((q.x - 128.0) / 9.0, 0.0)) * smoothstep(62.0, 72.0, q.y) * (1.0 - smoothstep(142.0, 150.0, q.y));\n' +
       'vec2 v = q - vec2(128.0, 104.0); float lo = abs(v.x) / 41.0 + abs(v.y) / 46.0, bd = plD2(vec2((lo - 1.0) * 11.0, 0.0)), co = pow(0.5 + 0.5 * cos(atan(v.y, v.x) * 2.0 - uPlT * 2.0), 5.0);\n' +
       'x = l.r * (1.0 - 0.9 * l.b) * d * uPlC * (0.42 + 1.1 * co * bd + 0.5 * f) + l.r * lam * mix(uPlC, vec3(1.0, 0.85, 0.45), ch) * ch * 1.5 + m * mix(uPlC, vec3(1.0, 0.85, 0.6), 0.4) * (1.05 + 0.6 * f);'
  };
  var vazia = null;
  function material(THREE, m, n, pend, baixa){
    if(m.userData.placa) return; m.userData.placa = 1;
    vazia = vazia || (function(){ var t = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); t.needsUpdate = true; return t; })();
    var E = uvDe(n, pend), u = { uPlT: U.uPlT, uPlN: U.uPlN, uPlM: U.uPlM, uPlL: { value: vazia }, uPlC: { value: new THREE.Color(T[n].cor) }, uPlE: { value: new THREE.Vector4(E[0], E[1], E[2], E[3]) }, uPlP: { value: cicloDe(n, pend) * T[n].cic } };
    new THREE.TextureLoader().load('assets/fx/placas/' + (pend ? 'sign0' : 'fsign0') + n + '.webp?v=4', function(t){ t.flipY = false; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.anisotropy = baixa ? 2 : 8; t.needsUpdate = true; u.uPlL.value = t; });
    var antes = m.onBeforeCompile, chave = m.customProgramCacheKey ? m.customProgramCacheKey() : '';
    m.onBeforeCompile = function(s, r){
      if(antes) antes.call(m, s, r); for(var k in u) s.uniforms[k] = u[k];
      s.fragmentShader = s.fragmentShader
        .replace('void main() {', 'uniform sampler2D uPlL; uniform float uPlT, uPlN, uPlP; uniform vec3 uPlC, uPlM; uniform vec4 uPlE;\n' + BASE + 'void main() {')
        /* madeira e ferragem ganham um bronze quente (era cinza) */
        .replace('#include <map_fragment>', '#include <map_fragment>\nvec3 plL = texture2D(uPlL, vMapUv).rgb; float plY = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11));\ndiffuseColor.rgb = mix(diffuseColor.rgb, plY * vec3(1.3, 0.98, 0.55), 0.4 * (1.0 - clamp(plL.r + plL.g, 0.0, 1.0))) * (1.0 - 0.8 * max(plL.r, plL.b * ' + (n === 3 ? '1.0' : '0.0') + '));')      /* o emblema apaga a luz do sol: de dia a cor nao lava para o branco */
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n{ vec2 q = (vMapUv - uPlE.zw) / uPlE.xy; vec3 l = plL, x = vec3(0.0); float d = 0.3 + 1.1 * plY, t = fract((uPlT + uPlP) / CIC);\n'.replace(/CIC/g, T[n].cic.toFixed(2)) +
          'if(q.x > 62.0 && q.x < 194.0 && q.y > 20.0 && q.y < ' + (pend && n !== 5 ? '200.0' : '184.0') + '){\n' + MOV[n].replace(/CIC/g, T[n].cic.toFixed(2)).replace(/ERG/g, pend ? '0.66' : '0.92').replace(/PND/g, pend ? '1.0' : '0.0') + '\n}\n' +
          'float nS = q.x / 128.0 - (fract(uPlT / 6.0 + uPlP * 0.13) * 5.0 - 1.0); x += l.g * vec3(1.0, 0.62, 0.2) * (0.5 + 0.06 * sin(uPlT * 1.5 + uPlP) + 0.6 * exp(-nS * nS * 30.0));\n' +      /* plaqueta do nome: ouro parado, com um reflexo a cada 6 s */
          'totalEmissiveRadiance += uPlN * x; }');
    };
    m.customProgramCacheKey = function(){ return chave + '|placa' + n + (pend ? 'p' : ''); }; m.needsUpdate = true;
  }
  /* onde esta cada placa: o triangulo que contem o meio do emblema na textura da o ponto, a direita, o alto (por 100 pixels do desenho) e a frente, o lado em que se le */
  function pontos(THREE, o, m, n, pend, inv, out){
    var g = o.geometry, P = g.attributes.position, W = g.attributes.uv, ix = g.index, tot = ix ? ix.count : P.count, E = uvDe(n, pend), cu = 128.3 * E[0] + E[2], cv = 109.7 * E[1] + E[3];
    var M = new THREE.Matrix3(), a = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()], t = [new THREE.Vector2(), new THREE.Vector2(), new THREE.Vector2()], mt = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld);
    if(m.map){ if(m.map.matrixAutoUpdate) m.map.updateMatrix(); M.copy(m.map.matrix); }
    for(var i = 0; i < tot; i += 3){
      for(var k = 0; k < 3; k++){ var q = ix ? ix.getX(i + k) : i + k; t[k].set(W.getX(q), W.getY(q)).applyMatrix3(M); a[k].set(P.getX(q), P.getY(q), P.getZ(q)); }
      var x1 = t[1].x - t[0].x, y1 = t[1].y - t[0].y, x2 = t[2].x - t[0].x, y2 = t[2].y - t[0].y, d = x1 * y2 - x2 * y1; if(Math.abs(d) < 1e-7) continue;
      var px = cu - t[0].x, py = cv - t[0].y, r = (px * y2 - x2 * py) / d, s = (x1 * py - px * y1) / d; if(r < 0 || s < 0 || r + s > 1) continue;
      a.forEach(function(v){ v.applyMatrix4(mt); });
      var e1 = a[1].clone().sub(a[0]), e2 = a[2].clone().sub(a[0]), c = a[0].clone().addScaledVector(e1, r).addScaledVector(e2, s);
      var dir = e1.clone().multiplyScalar(y2 / d).addScaledVector(e2, -y1 / d).multiplyScalar(E[0] * 100), alto = e2.clone().multiplyScalar(x1 / d).addScaledVector(e1, -x2 / d).multiplyScalar(-E[1] * 100), fr = dir.clone().cross(alto).normalize();
      if(out.some(function(z){ return z.c.distanceTo(c) < .5 && z.fr.dot(fr) > .5; })) continue;
      out.push({ n: n, pend: pend, c: c, dir: dir, alto: alto, fr: fr });
    }
  }
  function efeitos(THREE, L){      /* halo (1 quadrado rente a placa) e faiscas (viradas para a camera) de todas as placas numa malha so */
    var pos = [], can = [], dir = [], alto = [], cor = [], inf = [], idx = [], n = 0, c = new THREE.Color();
    function quad(p, s, tipo, sem){ c.setHex(T[p.n].cor); [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(function(q){ pos.push(p.c.x, p.c.y, p.c.z); can.push(q[0], q[1], s, sem); dir.push(p.dir.x, p.dir.y, p.dir.z); alto.push(p.alto.x, p.alto.y, p.alto.z); cor.push(c.r, c.g, c.b); inf.push(p.n, tipo, cicloDe(p.n, p.pend), T[p.n].cic); }); idx.push(n, n + 1, n + 2, n, n + 2, n + 3); n += 4; }
    L.forEach(function(p, i){ quad(p, 1, 0, i * .37); var N = p.pend ? 6 : 14, tam = Math.max(.014, Math.min(.07, p.alto.length() * .014)); for(var k = 0; k < N; k++) quad(p, tam * (.7 + .6 * ((k * .618) % 1)), 1, ((k * .7548 + i * .31) % 1) + .001); });
    var g = new THREE.BufferGeometry(); function at(k, a, s){ g.setAttribute(k, new THREE.Float32BufferAttribute(a, s)); } at('position', pos, 3); at('aC', can, 4); at('aD', dir, 3); at('aA', alto, 3); at('aK', cor, 3); at('aT', inf, 4); g.setIndex(idx);
    var m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: U,
      vertexShader: 'attribute vec4 aC, aT; attribute vec3 aD, aA, aK; uniform float uPlT; uniform vec3 uPlM; varying vec2 vQ; varying vec4 vC;\nfloat h(float x){ return fract(sin(x * 91.345) * 47453.5453); }\n' +
        'void main(){ vec3 N = normalize(cross(aD, aA)), p = position, k = aT.x > 2.5 && aT.x < 3.5 ? uPlM : aK; float s = aC.w, al = 1.0, t = fract(uPlT / aT.w + aT.z); vQ = aC.xy; vec4 mv;\n' +
        ' if(aT.y < 0.5){ float f = aT.x > 2.5 && aT.x < 3.5 ? 0.0 : step(0.68, t) * exp(-(t - 0.68) * aT.w * 4.5); p += aD * aC.x * 0.85 + aA * aC.y * 0.95 + N * 0.14; al = 0.055 + 0.012 * sin(uPlT * 1.6 + s * 17.0) + 0.1 * f; mv = modelViewMatrix * vec4(p, 1.0); }\n' +
        ' else { vec2 o; float n = 0.16, z = 1.0;\n' +
        '  if(aT.x > 2.5 && aT.x < 3.5){ t = fract(uPlT * (0.2 + 0.14 * h(s)) + s * 7.0); o = vec2(126.0 + sin(t * 9.0 + s * 30.0) * (3.0 + 9.0 * t), 48.0 - t * 42.0); al = 0.8 * smoothstep(0.0, 0.1, t) * (1.0 - smoothstep(0.5, 1.0, t)); z = 0.7 + t; }\n' +      /* vapor que sai do gargalo */
        '  else if(aT.x > 5.5){ t = fract(uPlT * (0.24 + 0.16 * h(s)) + s * 7.0); o = vec2(128.0 + (h(s + 1.0) - 0.5) * 62.0 * (1.0 - 0.5 * t) + sin(t * 7.0 + s * 20.0) * 4.0, 128.0 - t * 92.0); al = smoothstep(0.0, 0.12, t) * (1.0 - smoothstep(0.5, 1.0, t)); }\n' +      /* fagulhas que sobem */
        '  else { float tt = (t - 0.68) * aT.w, a = (aT.x < 1.5 ? mix(3.3, 6.1, h(s + 2.0)) : 6.2832 * h(s + 2.0)), v = mix(45.0, 120.0, h(s + 4.0)), vida = 0.35 + 0.4 * h(s + 6.0); o = aT.x < 1.5 ? vec2(117.0, 96.0) : (aT.x < 2.5 ? vec2(127.0, 62.0) : (aT.x < 4.5 ? vec2(127.7, 116.0) : vec2(111.0, 126.0)));\n' +      /* estouro na hora da batida */
        '   o += vec2(cos(a), sin(a)) * v * tt + vec2(0.0, 130.0) * tt * tt; n += 0.25 * tt; al = step(0.0, tt) * (1.0 - smoothstep(vida * 0.4, vida, tt)) * 1.3; z = 1.25 - tt; }\n' +
        '  p += aD * (o.x - 128.0) * 0.01 - aA * (o.y - 110.0) * 0.01 + N * n; mv = modelViewMatrix * vec4(p, 1.0); mv.xy += aC.xy * aC.z * max(z, 0.2); }\n' +
        ' al *= 1.0 - smoothstep(70.0, 130.0, -mv.z); vC = vec4(k, al); if(al < 0.004) gl_Position = vec4(2.0, 2.0, 2.0, 1.0); else gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'uniform float uPlN; varying vec2 vQ; varying vec4 vC; void main(){ float d = dot(vQ, vQ); if(d > 1.0) discard; float f = 1.0 - d; f *= f; gl_FragColor = vec4(mix(vC.rgb, vec3(1.0), pow(f, 5.0) * step(0.4, vC.a) * 0.6) * f * vC.a * uPlN, 1.0);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' });
    var me = new THREE.Mesh(g, m); me.name = 'PLACAS_LUZ'; me.frustumCulled = false; me.renderOrder = 4; me.castShadow = me.receiveShadow = false; return me;
  }
  /* chamado pelo js/mapa_vivo.js com o mapa pronto (antes do preparo dos shaders) */
  C.liga = function(THREE, gr, opt){
    var L = [], inv = new THREE.Matrix4().copy(gr.matrixWorld).invert(), veneno = new THREE.Color(0x49e01c), vida = new THREE.Color(0xff2a48), prox = 0;
    U.uPlM.value = U.uPlM.value || veneno.clone();
    gr.traverse(function(o){ if(!o.isMesh || Array.isArray(o.material)) return; var r = /^interior_B_(f?)sign0([1-6])$/.exec(o.material.name || ''); if(!r) return; material(THREE, o.material, +r[2], !r[1], !!(opt && opt.baixa)); try { pontos(THREE, o, o.material, +r[2], !r[1], inv, L); } catch(e){ console.warn('[placas]', e); } });
    C.lista = L; if(!L.length) return 0;
    var me = efeitos(THREE, L); gr.add(me); me.updateMatrixWorld(true); me.matrixAutoUpdate = false; C.malha = me;
    me.onBeforeRender = function(){
      var t = performance.now() / 1000; U.uPlT.value = t % 2394;
      var k = .5 + .5 * Math.sin(t * Math.PI / 6), v = k < .42 ? 0 : (k > .58 ? 1 : (k - .42) / .16); U.uPlM.value.copy(veneno).lerp(vida, v * v * (3 - 2 * v));      /* pocao: ~4 s veneno, ~4 s vida, com passagem suave */
      if(t > prox){ prox = t + 1; try { U.uPlN.value = window.CeuL2 ? 1 + .25 * (1 - CeuL2.noite(CeuL2.hora())) : 1; } catch(e){} }      /* de dia um pouco mais forte, para vencer o sol */
    };
    return L.length;
  };
  return C;
})();
