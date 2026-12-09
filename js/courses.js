// 確認用のコース一覧ページ(courses.html)。ゲームと同じデータ(config.js / story.js)から作るので、コースを直せば自動で変わる。
import { CAMPAIGN, STAGE_DEFS, TUTORIAL_DEFS, COURSE_INFO, ENEMIES, WIDTH, HEIGHT, PAD_LOCK, tutorialFor, stageFor } from './config.js';
import { STORY, SPEAKERS } from './story.js';
import { lockInfo } from './game.js';
import { drawCourse } from './art.js';

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const talk = lines => (lines && lines.length ? lines.map(([who, text]) => `<div class="talk"><span class="who" style="color:${SPEAKERS[who] || '#fff'}">${esc(who)}</span>「${esc(text)}」</div>`).join('') : '<div class="talk">（会話なし）</div>');

function enemySummary(stage) {
  const cnt = {};
  for (const s of stage.spawns) cnt[s.type] = (cnt[s.type] || 0) + 1;
  const list = Object.entries(cnt).sort((a, b) => b[1] - a[1]).map(([t, n]) => `${esc(ENEMIES[t].name)} ${n}体`).join('、');
  return `${list}（合計 約${stage.spawns.length}体・${stage.waveCount}ウェーブ）`;
}

const list = document.getElementById('list');
CAMPAIGN.forEach(c => {
  const stage = c.tutorial != null ? tutorialFor(c.tutorial) : stageFor(c.stage, 'normal');
  const info = COURSE_INFO[c.id] || {}, story = STORY[c.id] || {};
  const lock = lockInfo(stage);
  const sec = document.createElement('section');
  const name = c.tutorial != null ? TUTORIAL_DEFS[c.tutorial].name : STAGE_DEFS[c.stage].name;
  sec.innerHTML = `<h2>${esc(name)}</h2><canvas width="${WIDTH}" height="${HEIGHT}"></canvas>
<div class="legend">置けない置き場: ${lock.locked.length}か所（入口から道の${Math.round(PAD_LOCK.ratio * 100)}%まで）／ 置ける置き場: ${stage.pads.length - lock.locked.length}か所</div>
<dl><dt>場所</dt><dd>${esc(info.place || '')}</dd><dt>仕掛け</dt><dd>${esc(info.gimmick || '')}</dd>
<dt>出てくる敵</dt><dd>${enemySummary(stage)}</dd></dl>
<div class="grid"><dl><dt>前の会話</dt><dd>${talk(story.before)}</dd></dl>
<dl><dt>後の会話</dt><dd>${talk(story.after)}${story.afterDark ? '<div class="legend">（暗転のあと）</div>' + talk(story.afterDark) : ''}</dd></dl></div>`;
  list.appendChild(sec);
  drawCourse(sec.querySelector('canvas').getContext('2d'), stage, lock);
});
