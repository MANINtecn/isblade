/* [01/01/2027] Newbie Guide do L2 (dono: "o NPC inicial que sempre da uns buffs"): magia de apoio para novatos, como no aCis Interlude
   (newbieBuffs.xml + Npc.java "SupportMagic"): de graca, 1 hora, do nivel 8 ao 24; da de uma vez todas as que servem para o tipo de classe e o nivel. */
const DUR = 3600;
/* [skill, nome, nivel minimo, nivel maximo, status, grupo (stackType), ordem, efeito do cliente] */
const W = [4322, 'Wind Walk', 8, 24, { runSpd: ['add', 33] }, 'speed_up', 3, 'm_u010_c'], SH = [4323, 'Shield', 11, 23, { pDef: ['mul', 1.15] }, 'pd_up', 4, 'wh_shield_ta'], LC = [4338, 'Life Cubic', 16, 19];
const TAB = {
  guerreiro: [W, SH,
    [4324, 'Bless the Body', 12, 22, { maxHp: ['mul', 1.35] }, 'max_hp_up', 7, 'wh_bless_the_body_ta'],
    [4325, 'Vampiric Rage', 13, 21, { absorbDam: ['add', 9] }, 'vampiric_attack', 5, 'm_u036_b'],
    [4326, 'Regeneration', 14, 20, { regHp: ['mul', 1.2] }, 'hp_regen_up', 4, 'wh_regeneration_ta'],
    [4327, 'Haste', 15, 19, { pAtkSpd: ['mul', 1.15] }, 'attack_time_down', 2, 'su_haste_ta'], LC],
  mistico: [W, SH,
    [4328, 'Bless the Soul', 12, 22, { maxMp: ['mul', 1.35] }, 'max_mp_up', 7, 'wh_bless_the_soul_ta'],
    [4329, 'Acumen', 13, 21, { mAtkSpd: ['mul', 1.3] }, 'casting_time_down', 4, 'su_acumen_ta'],
    [4330, 'Concentration', 14, 20, { cancel: ['add', -18] }, 'cancel_prob_down', 2, 'su_concentration_ta'],
    [4331, 'Empower', 15, 19, { mAtk: ['mul', 1.55] }, 'ma_up', 2, 'su_empower_ta'], LC]
};
const NV_MIN = 8, NV_MAX = 24;
let dep = null;
const agora = () => dep.agora();
function liga(d){ dep = d; }      /* d.lugar(): onde o guia esta agora (o GM muda pelo F10) */
const tabela = (mago, lv) => TAB[mago ? 'mistico' : 'guerreiro'].filter(b => lv >= b[2] && lv <= b[3]);
/* devolve o texto da recusa (fala nativa), null (ignora) ou '' se as magias foram lancadas */
function pede(c, J, t){
  if(!J.pers || J.morto || t - (J.novT || 0) < 1) return null; J.novT = t;
  const L = dep.lugar();
  if(!L || c.mapa !== 'cidade' || Math.hypot(J.x - L.x, J.z - L.z) > 9) return 'Chegue mais perto para receber a magia de apoio.';
  const lv = J.pers.level || 1;
  if(lv > NV_MAX) return 'Só um personagem novato de <font color="#e5b338">nível ' + NV_MAX + '</font> ou menos pode receber a minha magia de apoio.';
  if(lv < NV_MIN) return 'Volte aqui quando chegar ao <font color="#e5b338">nível ' + NV_MIN + '</font>. Aí eu lhe darei a magia de apoio.';
  tabela(dep.SL2.ehMago(J.pers.classe), lv).forEach((b, i) => setTimeout(() => {      /* uma logo depois da outra, para cada efeito aparecer */
    if(J.morto || c.jog.get(J.id) !== J) return;
    if(!b[4]){ dep.Pets.daCubo(c, J, { cid: 3, cura: 201, delay: 13, vida: DUR }, agora()); return; }
    const st = Object.assign({}, b[4], { grupo: ['set', b[5]], ordem: ['set', b[6]] });
    if(!dep.poeBuff(J, { st, ate: agora() + DUR, n: b[1], id: b[0] }, agora())) return;      /* ja tem um mais forte do mesmo grupo */
    dep.difunde(c, { t: 'sup', k: 'buffl2', de: J.id, x: J.x, z: J.z, l: [J.id], dur: DUR, atk: 0, def: 0, n: b[1], fx: b[7], st, id: b[0], g: b[5] });
  }, i * 350));
  return '';
}
module.exports = { liga, pede, tabela, TAB, DUR };
