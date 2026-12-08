// ストーリーの会話文。書き換えるときはこのファイルだけ。
// 並びは CAMPAIGN（config.js）の id ごとに before=ステージの前（なければ省略）/ after=クリアのあと。
// 行は [話す人, セリフ]。人が増えたら SPEAKERS に色を足す。
export const SPEAKERS = {
  'ガルド隊長': '#ffd84a',
  '魔王': '#d86bff',
  '主人公': '#6ab8ff',
  '弓兵': '#7fe07f',
  '魔法使い': '#ff9ad5',
};

// tutorial2.after は「魔王が道の奥に姿を見せる（ゲーム画面）→ after の会話 → 画面が暗くなる → afterDark の会話」の順
export const STORY = {
  tutorial1: {
    after: [['ガルド隊長', '生き残ったな。……名前を覚えておこう']],
  },
  tutorial2: {
    bossAppears: true,
    after: [['ガルド隊長', 'あれは俺が止める。お前は砦に残れ。持ち場を守れ、それが命令だ']],
    afterDark: [['弓兵', '隊長は戻りませんでした。……この兜を、あなたに、と']],
  },
  stage1: {
    after: [['弓兵', 'さすが、あの人が選んだだけはありますね']],
  },
  stage2: {
    after: [['主人公', '隊長の剣、取り返したぞ']],
  },
  stage3: {
    after: [['主人公', '隊長。持ち場、守りきりましたよ']],
  },
};

// 会話がないステージは空（そのまま始まる）
export const storyFor = (id, when) => (STORY[id] && STORY[id][when]) || [];
