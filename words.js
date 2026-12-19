// 【临时词表】初一上学期常见词，16 个，只为试玩法手感用。
// 课本是哪个版本、哪个单元还没问到，问到后整份换掉。
// chunks：第三种玩法「连斩」里把单词切成的几块，拼起来要等于 en。
// audio：audio/ 文件夹里的发音（电脑自带英文语音生成，临时）。
window.WORDS = [
  { en: 'friend',     zh: '朋友',     chunks: ['fri', 'end'] },
  { en: 'family',     zh: '家庭',     chunks: ['fam', 'i', 'ly'] },
  { en: 'sister',     zh: '姐妹',     chunks: ['sis', 'ter'] },
  { en: 'brother',    zh: '兄弟',     chunks: ['bro', 'ther'] },
  { en: 'parent',     zh: '父亲或母亲', chunks: ['par', 'ent'] },
  { en: 'teacher',    zh: '老师',     chunks: ['tea', 'cher'] },
  { en: 'classroom',  zh: '教室',     chunks: ['class', 'room'] },
  { en: 'library',    zh: '图书馆',   chunks: ['li', 'bra', 'ry'] },
  { en: 'pencil',     zh: '铅笔',     chunks: ['pen', 'cil'] },
  { en: 'eraser',     zh: '橡皮',     chunks: ['e', 'ras', 'er'] },
  { en: 'dictionary', zh: '词典',     chunks: ['dic', 'tion', 'ary'] },
  { en: 'schoolbag',  zh: '书包',     chunks: ['school', 'bag'] },
  { en: 'birthday',   zh: '生日',     chunks: ['birth', 'day'] },
  { en: 'color',      zh: '颜色',     chunks: ['col', 'or'] },
  { en: 'English',    zh: '英语',     chunks: ['Eng', 'lish'] },
  { en: 'question',   zh: '问题',     chunks: ['ques', 'tion'] },
].map(function (w) { w.audio = 'audio/' + w.en.toLowerCase() + '.m4a'; return w; });
