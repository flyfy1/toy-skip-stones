// Skipping Stones: this toy's own interface text in five languages (toy-specific, not a shared file).
// The text every toy shares (names for the More menu, Share, About) lives in i18n.ts; the card's text in cards.ts.
// skip_labels: the words on the stones, '|'-separated, in throwing order (the first is always first). zh is things
// paid for and never used (打水漂); en is things people skip; es, fr and ja each follow their own water idiom.

const en = {
  name_skip: "Skipping Stones",
  desc_skip: "A lake at dusk and a pile of flat stones, each with something written on it that people skip. Flick one: the speed decides how many times it skips, and every skip leaves a ring that keeps spreading and crossing the others.",
  hint_skip: "Flick a stone up and let go",
  skip_best: "Best: {n} skips",
  skip_best0: "Flick a stone",
  skip_labels: "The gym|Leg day|Breakfast|Flossing|The terms and conditions|The intro|The 8 a.m. meeting|The ad|Stretching|The stairs|Sunscreen|The tutorial",
}

const zhCN: typeof en = {
  name_skip: "打水漂",
  desc_skip: "黄昏的湖边，一堆扁石头，每块上面写着一样花了钱却没用上的东西。往上一甩：甩得多快，就漂几下；每漂一下留一圈涟漪，一圈圈散开、交叠。",
  hint_skip: "捏起一块石头，往上一甩",
  skip_best: "最多 {n} 个水漂",
  skip_best0: "甩一块试试",
  skip_labels: "健身年卡|网课|空气炸锅|瑜伽垫|没拆封的书|视频会员|吉他|跑步机|考证资料|榨汁机|游泳卡|凑单买的东西",
}

const es: typeof en = {
  name_skip: "Piedras al Agua",
  desc_skip: "Un lago al atardecer y un montón de piedras planas, cada una con algo escrito que pagaste y nunca usaste. Lanza una hacia arriba: la velocidad decide cuántas veces rebota, y cada rebote deja un anillo que se abre y cruza los demás.",
  hint_skip: "Lanza una piedra hacia arriba y suéltala",
  skip_best: "Récord: {n} rebotes",
  skip_best0: "Lanza una piedra",
  skip_labels: "El gimnasio|El curso online|La freidora de aire|La esterilla de yoga|El libro sin abrir|La suscripción|La guitarra|La cinta de correr|Las clases de inglés|La licuadora|El bono de piscina|Lo del carrito",
}

const fr: typeof en = {
  name_skip: "Ricochets",
  desc_skip: "Un lac au crépuscule et un tas de galets plats, chacun portant un projet tombé à l’eau. Lancez-en un vers le haut : la vitesse décide du nombre de ricochets, et chaque ricochet laisse un cercle qui s’élargit et croise les autres.",
  hint_skip: "Lancez un galet vers le haut et lâchez",
  skip_best: "Record : {n} ricochets",
  skip_best0: "Lancez un galet",
  skip_labels: "Le régime|Le footing du matin|Les cours de piano|Le grand ménage|Le roman|Le potager|Apprendre l’italien|Le dry january|Ranger le garage|La salle de sport|Le bilan de santé|Se coucher tôt",
}

const ja: typeof en = {
  name_skip: "水切り",
  desc_skip: "夕暮れの湖と、平たい石の山。石には水に流したいことが書いてあります。上に向かって投げると、速さで跳ねる回数が決まり、跳ねるたびに波紋が広がって重なります。",
  hint_skip: "石をつまんで、上に投げて放す",
  skip_best: "最高 {n} 回",
  skip_best0: "石を投げてみよう",
  skip_labels: "昨日の失言|三日坊主の日記|積ん読|未読メール|年会費|二度寝|黒歴史|衝動買い|既読スルー|気まずい会議|返信忘れ|締め切り",
}

export default { en, 'zh-CN': zhCN, es, fr, ja } as const
