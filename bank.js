// 【临时词库】快斩用，约 190 个词，分 4 档。只为试手感，不是哪本课本的正式词表。
// 玩家在新加坡上中学（英语授课），所以用英式拼写（colour、behaviour、realise）。
// 第 1 档：初一常见词；第 2 档：中学常用；第 3 档：新加坡中学偏难；第 4 档：作文里用的高级词。
// 格式：英文|中文|近义组。同一组的词互相不当干扰项，免得两个选项都算对。
// 课本版本、学校词表问到后整份换掉。
(function () {
  var T = {
    1: [
      'friend|朋友', 'family|家庭', 'sister|姐妹', 'brother|兄弟', 'parent|家长', 'teacher|老师',
      'classroom|教室', 'library|图书馆', 'pencil|铅笔', 'eraser|橡皮擦', 'dictionary|词典', 'schoolbag|书包',
      'birthday|生日', 'colour|颜色', 'English|英语', 'question|问题', 'answer|答案', 'breakfast|早餐',
      'kitchen|厨房', 'window|窗户', 'garden|花园', 'weather|天气', 'holiday|假期', 'weekend|周末',
      'homework|作业', 'subject|科目', 'history|历史', 'science|科学', 'music|音乐', 'animal|动物',
      'elephant|大象', 'vegetable|蔬菜', 'sandwich|三明治', 'hospital|医院', 'doctor|医生', 'market|市场',
      'hungry|饥饿的', 'tired|疲倦的', 'beautiful|美丽的', 'different|不同的', 'important|重要的', 'interesting|有趣的',
      'favourite|最喜欢的', 'umbrella|雨伞', 'bicycle|自行车', 'museum|博物馆', 'together|一起'
    ],
    2: [
      'environment|环境', 'experience|经历', 'adventure|冒险', 'journey|旅程', 'festival|节日', 'tradition|传统',
      'culture|文化', 'community|社区', 'neighbour|邻居', 'government|政府', 'language|语言', 'knowledge|知识',
      'opinion|观点', 'decision|决定', 'competition|比赛', 'success|成功', 'courage|勇气', 'patience|耐心',
      'energy|能量', 'pollution|污染', 'recycle|回收利用', 'protect|保护', 'prevent|预防', 'improve|改善',
      'encourage|鼓励', 'celebrate|庆祝', 'describe|描述', 'explain|解释', 'imagine|想象', 'realise|意识到',
      'suggest|建议', 'compare|比较', 'prepare|准备', 'achieve|达成', 'popular|受欢迎的', 'comfortable|舒服的',
      'dangerous|危险的', 'healthy|健康的', 'careful|小心的', 'honest|诚实的', 'polite|有礼貌的', 'nervous|紧张的',
      'excited|兴奋的', 'surprised|惊讶的', 'embarrassed|尴尬的', 'curious|好奇的', 'generous|慷慨的', 'confident|自信的'
    ],
    3: [
      'consequence|后果', 'responsibility|责任', 'opportunity|机会', 'technology|科技', 'solution|解决办法', 'behaviour|行为',
      'influence|影响', 'attitude|态度', 'ambition|抱负', 'determination|决心', 'evidence|证据', 'priority|优先事项',
      'atmosphere|气氛', 'scenery|风景', 'analyse|分析', 'contribute|贡献', 'emphasise|强调', 'persuade|说服',
      'recover|恢复', 'survive|幸存', 'struggle|挣扎', 'hesitate|犹豫|hesitant', 'abandon|抛弃', 'reluctant|不情愿的|hesitant',
      'anxious|焦虑的', 'frustrated|沮丧的', 'grateful|感激的', 'independent|独立的', 'reliable|可靠的', 'efficient|高效的',
      'significant|重大的', 'obvious|明显的', 'accurate|准确的', 'appropriate|恰当的', 'ancient|古老的', 'enormous|巨大的',
      'fragile|易碎的', 'permanent|永久的', 'temporary|临时的', 'frequently|经常', 'eventually|最终', 'immediately|立刻',
      'gradually|逐渐地', 'desperately|拼命地', 'sympathy|同情'
    ],
    4: [
      'exhilarated|极度兴奋的|joy', 'jubilant|欢欣鼓舞的|joy', 'apprehensive|忐忑不安的|fear', 'petrified|吓呆了的|fear',
      'meticulous|一丝不苟的', 'resilient|坚韧的|persist', 'compassionate|有同情心的|care', 'indifferent|漠不关心的',
      'arrogant|傲慢的', 'humble|谦逊的', 'timid|胆怯的', 'furious|暴怒的', 'devastated|悲痛欲绝的|dark',
      'sombre|阴沉的|dark', 'bewildered|困惑不解的', 'astonished|大吃一惊的', 'ominous|不祥的|dark', 'eerie|阴森的|dark',
      'serene|宁静的', 'vivid|生动的', 'scorching|灼热的', 'persevere|坚持不懈|persist', 'contemplate|沉思',
      'reminisce|追忆往事|past', 'scrutinise|仔细审视', 'plummet|骤降', 'glimpse|瞥见', 'stagger|踉跄',
      'linger|逗留', 'vanish|消失', 'cherish|珍惜', 'overwhelmed|不知所措的', 'solitude|独处', 'nostalgia|怀旧之情|past',
      'dilemma|两难的处境', 'catastrophe|大灾难', 'triumph|胜利', 'sacrifice|牺牲', 'gratitude|感激之情', 'remorse|悔恨',
      'anticipation|期待', 'integrity|正直', 'empathy|同理心|care', 'vulnerable|脆弱的', 'spontaneous|自发的'
    ]
  };
  var bank = [];
  [1, 2, 3, 4].forEach(function (t) {
    T[t].forEach(function (s) {
      var p = s.split('|');
      bank.push({ en: p[0], zh: p[1], g: p[2] || '', t: t, audio: 'audio/' + p[0].toLowerCase() + '.m4a' });
    });
  });
  window.BANK = bank;
})();
