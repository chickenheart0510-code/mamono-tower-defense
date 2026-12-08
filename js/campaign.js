// 遊ぶ順番（チュートリアル→ステージ）の扱い。描画・DOMには依存しない。
import { CAMPAIGN, tutorialFor } from './config.js';
import { Game } from './game.js';

export const isTutorial = i => CAMPAIGN[i] && CAMPAIGN[i].tutorial != null;
export const campaignId = i => CAMPAIGN[i].id;

// 番号 i のゲームを作る。チュートリアルは難しさを選ばず「ふつう」固定
export function newCampaignGame(i, difficulty = 'normal') {
  const c = CAMPAIGN[i];
  if (c.tutorial != null) return new Game(0, 'normal', tutorialFor(c.tutorial));
  return new Game(c.stage, difficulty);
}

// 古いセーブ（チュートリアルがなかった頃）は、遊べたステージ数にチュートリアルの分を足す
export function migrateSave(save) {
  if (save.ver >= 2) return save;
  const tutorials = CAMPAIGN.filter(c => c.tutorial != null).length;
  save.cleared = (save.cleared || 0) > 0 ? save.cleared + tutorials : 0;
  save.ver = 2;
  return save;
}
