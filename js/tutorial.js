// チュートリアルの案内。いまの状況から「どこを光らせるか」と短い説明を決めるだけ（描画・DOMには依存しない）。
// 戻り値: { text, pad?: 光らせる置き場の番号, button?: 'archer'|'mage'|'ice'|'up'|'fix' } / ガイドなしは null
// ui = { selected: 選んでいる塔の種類, selPad: パネルを開いている塔の置き場(なし=-1) }
import { TOWERS } from './config.js';

const PLACE_PADS = [2, 4]; // 道のそばの置き場（1つ目・2つ目のおすすめ）

function placeGuide(game, ui, text2) {
  const n = game.towers.length;
  if (n >= 2) return null;
  if (game.gold < TOWERS.archer.cost) return null;
  if (n === 0 && ui.selected !== 'archer') return { text: 'まず下の「弓兵の塔」ボタンを押そう', button: 'archer' };
  if (n === 0) return { text: '光っている場所をタップして、弓兵の塔を置こう', pad: PLACE_PADS[0] };
  if (ui.selected !== 'archer') return { text: '「弓兵の塔」を選んで、もう1つ置こう', button: 'archer' };
  return { text: text2 || 'お金があれば、もう1つ置こう（光る場所）', pad: PLACE_PADS[1] };
}

export function tutorialHint(game, ui) {
  if (!game || !game.tutorial || game.state !== 'playing') return null;
  const place = placeGuide(game, ui, game.tutorial === 'place' ? '塔は多いほど安心。もう1つ置こう' : null);
  if (game.tutorial === 'place') {
    if (place) return place;
    return { text: game.enemies.length ? '塔が自動で撃つよ。何もない地面をタップすると雷が落ちる' : '敵が来るまで待とう。余ったお金で塔を増やしてもOK' };
  }
  // 修理と強化
  if (place) return place;
  const sel = ui.selPad >= 0 ? game.towers.find(t => t.pad === ui.selPad) : null;
  const hurt = game.towers.find(t => t.hp < t.maxHp && t.repairing <= 0);
  if (hurt) {
    if (!sel || sel !== hurt) return { text: '塔が殴られた！光っている塔をタップしよう', pad: hurt.pad };
    if (game.canRepair(hurt.pad)) {
      return game.gold >= game.repairCost(hurt.pad)
        ? { text: '「修理」を押すとお金で直る（直している間は撃てない）', button: 'fix' }
        : { text: 'お金が足りない。敵を倒してお金をためよう' };
    }
    return { text: '殴られている間は直せない。オークを倒すまで待とう' };
  }
  if (game.towers.some(t => t.repairing > 0)) return { text: '修理中……終わるまで待とう' };
  const up = game.towers.find(t => t.lv < 3 && !t.broken);
  const upgraded = game.towers.some(t => t.lv > 1);
  if (!upgraded && up) {
    if (!sel) return { text: '余裕があれば塔をタップして強化しよう（光る塔）', pad: up.pad };
    return game.canUpgrade(sel.pad)
      ? { text: '「強化」を押すと、射程・攻撃・連射が伸びる', button: 'up' }
      : { text: '強化にはお金がいる。敵を倒してためよう' };
  }
  return { text: 'オークは塔を殴る。傷んだら修理、余裕があれば強化！' };
}
