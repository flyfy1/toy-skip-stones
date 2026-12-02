// Skipping Stones: this toy's own interface text in five languages (toy-specific, not a shared file).
// The text every toy shares (names for the More menu, Share, About) lives in i18n.ts; the card's text in cards.ts.
// skip_labels: the words on the stones, '|'-separated, in throwing order (the first is always first). zh is things
// paid for and never used (打水漂); en is things people skip; es is money thrown away (tirar el dinero), fr plans
// that fell through (tomber à l'eau), ja things to let go of (水に流す).
// The label toast: skip_t5 (5 or more), skip_t1 (1 to 4), skip_t0 (a lob), skip_tf (the far shore); {times} is
// skip_once / skip_twice / skip_times.

const en = {
  name_skip: "Skipping Stones",
  desc_skip: "A lake at dusk and a pile of flat stones, each with something written on it that people skip. Flick one: the speed decides how many times it skips, and every skip leaves a ring that keeps spreading and crossing the others.",
  hint_skip: "Pick up a stone, flick it up, let go",
  skip_best: "Best: {n} skips",
  skip_best0: "Flick a stone",
  skip_input: "Write something you skip",
  skip_labels: "The gym|Leg day|Breakfast|Flossing|The terms and conditions|The intro|The 8 a.m. meeting|The ad|Stretching|The stairs|Sunscreen|The tutorial",
  skip_once: "once",
  skip_twice: "twice",
  skip_times: "{n} times",
  skip_t5: "{label}: skipped {times}.",
  skip_t1: "{label}: skipped {times}. Barely.",
  skip_t0: "{label}: could not even skip it.",
  skip_tf: "{label}: skipped {times}… and landed on the far shore.",
  skip_moon: "The monkey fished for the moon. You throw rocks at it.",
  skip_far: "Far shore: WHO WAS THAT?",
  skip_duck: "Duck: ?",
  skip_rival: "Someone skipped “{label}” {n} times. Beat that?",
}

const zhCN: typeof en = {
  name_skip: "打水漂",
  desc_skip: "黄昏的湖边，一堆扁石头，每块上面写着一样花了钱却没用上的东西。往上一甩：甩得多快，就漂几下；每漂一下留一圈涟漪，一圈圈散开、交叠。",
  hint_skip: "捏起一块石头，往上一甩，松手",
  skip_best: "最多 {n} 个水漂",
  skip_best0: "甩一块试试",
  skip_input: "写一样打了水漂的钱",
  skip_labels: "健身年卡|网课|空气炸锅|瑜伽垫|没拆封的书|视频会员|吉他|跑步机|考证资料|榨汁机|游泳卡|凑单买的东西",
  skip_once: "1 个水漂",
  skip_twice: "2 个水漂",
  skip_times: "{n} 个水漂",
  skip_t5: "{label}，打了 {times}。",
  skip_t1: "{label}，打了 {times}。听了个响。",
  skip_t0: "{label}，直接沉了。连个响都没有。",
  skip_tf: "{label}，打了 {times}……漂到对岸去了。",
  skip_moon: "猴子捞月，你砸月。",
  skip_far: "对岸：谁啊？！",
  skip_duck: "鸭子：？",
  skip_rival: "有人把「{label}」打了 {n} 个水漂。比 TA 多？",
}

const es: typeof en = {
  name_skip: "Piedras al Agua",
  desc_skip: "Un lago al atardecer y un montón de piedras planas, cada una con algo escrito que pagaste y nunca usaste. Lanza una hacia arriba: la velocidad decide cuántas veces rebota, y cada rebote deja un anillo que se abre y cruza los demás.",
  hint_skip: "Coge una piedra, lánzala hacia arriba y suéltala",
  skip_best: "Récord: {n} rebotes",
  skip_best0: "Lanza una piedra",
  skip_input: "Escribe algo que tiraste al agua",
  skip_labels: "El gimnasio|El curso online|La freidora de aire|La esterilla de yoga|El libro sin abrir|La suscripción|La guitarra|La cinta de correr|Las clases de inglés|La licuadora|El bono de piscina|Lo del carrito",
  skip_once: "un rebote",
  skip_twice: "dos rebotes",
  skip_times: "{n} rebotes",
  skip_t5: "{label}: {times} y al agua. Dinero tirado.",
  skip_t1: "{label}: {times} y al agua. Por los pelos.",
  skip_t0: "{label}: al fondo sin un solo rebote.",
  skip_tf: "{label}: {times}… y a la otra orilla.",
  skip_moon: "El mono quería pescar la luna. Tú le tiras piedras.",
  skip_far: "Otra orilla: ¿¡QUIÉN HA SIDO!?",
  skip_duck: "Pato: ?",
  skip_rival: "Alguien hizo rebotar «{label}» {n} veces. ¿Lo superas?",
}

const fr: typeof en = {
  name_skip: "Ricochets",
  desc_skip: "Un lac au crépuscule et un tas de galets plats, chacun portant un projet tombé à l’eau. Lancez-en un vers le haut : la vitesse décide du nombre de ricochets, et chaque ricochet laisse un cercle qui s’élargit et croise les autres.",
  hint_skip: "Prenez un galet, lancez-le vers le haut, lâchez",
  skip_best: "Record : {n} ricochets",
  skip_best0: "Lancez un galet",
  skip_input: "Écrivez un projet tombé à l’eau",
  skip_labels: "Le régime|Le footing du matin|Les cours de piano|Le grand ménage|Le roman|Le potager|Apprendre l’italien|Le dry january|Ranger le garage|La salle de sport|Le bilan de santé|Se coucher tôt",
  skip_once: "un ricochet",
  skip_twice: "deux ricochets",
  skip_times: "{n} ricochets",
  skip_t5: "{label} : {times}, puis tombé à l’eau.",
  skip_t1: "{label} : {times}, à peine. Tombé à l’eau.",
  skip_t0: "{label} : tombé à l’eau direct. Pas un ricochet.",
  skip_tf: "{label} : {times}… jusqu’à l’autre rive.",
  skip_moon: "Le singe voulait pêcher la lune. Vous lui jetez des cailloux.",
  skip_far: "L’autre rive : C’EST QUI, ÇA ?!",
  skip_duck: "Canard : ?",
  skip_rival: "Quelqu’un a fait ricocher « {label} » {n} fois. À vous ?",
}

const ja: typeof en = {
  name_skip: "水切り",
  desc_skip: "夕暮れの湖と、平たい石の山。石には水に流したいことが書いてあります。上に向かって投げると、速さで跳ねる回数が決まり、跳ねるたびに波紋が広がって重なります。",
  hint_skip: "石をつまんで、上に投げて放す",
  skip_best: "最高 {n} 回",
  skip_best0: "石を投げてみよう",
  skip_input: "水に流したいことを書く",
  skip_labels: "昨日の失言|三日坊主の日記|積ん読|未読メール|年会費|二度寝|黒歴史|衝動買い|既読スルー|気まずい会議|返信忘れ|締め切り",
  skip_once: "1 回",
  skip_twice: "2 回",
  skip_times: "{n} 回",
  skip_t5: "{label}、{times}跳ねて水に流れた。",
  skip_t1: "{label}、{times}だけ。音がしただけ。",
  skip_t0: "{label}、そのまま沈んだ。音もしない。",
  skip_tf: "{label}、{times}跳ねて…向こう岸まで流れた。",
  skip_moon: "猿は月をすくおうとした。あなたは石を投げる。",
  skip_far: "向こう岸：誰だ！？",
  skip_duck: "アヒル：？",
  skip_rival: "誰かが「{label}」を {n} 回跳ねさせた。超えられる？",
}

export default { en, 'zh-CN': zhCN, es, fr, ja } as const
