import { portfolioWorks as original } from './static/works-data.js';

export const groups = {
  web: { interactive: '趣味交互', information: '信息服务' },
  article: { travel: '旅途', reviews: '影评', life: '生活' },
};

export const portfolioWorks = {
  ...original,
  web: [
    ...original.web.map(work => ({ ...work, group: work.group || 'interactive' })),
    {
      id: 'dusk-orbit', title: 'Dusk Orbit', group: 'interactive',
      url: 'https://dusk-orbit.pages.dev/', cover: '/media/works/dusk-orbit.png',
      alt: '黄昏中的像素空间站，飞船正贴着甲板飞向带光环的行星',
      caption: '贴着空间站的甲板飞一会儿，看塔楼从两侧掠过。',
      description: '我做了一座停在黄昏里的像素空间站。你可以贴着甲板飞，看塔楼从两侧掠过，也可以切进座舱，迎着那颗带光环的行星再飞一会儿。',
    },
  ],
  workflow: [
    ...original.workflow,
    {
      id: 'meeting-tree', title: '会议助手访谈树',
      url: 'https://meeting-interview-tree.pages.dev/', cover: '/media/works/meeting-tree.png',
      alt: '英文会议访谈树，核心问题右侧展开了频率、以后和回溯等追问',
      caption: '从一场真实的英文会议问起，把核心问题和每一步追问画成一棵树。',
      description: '为 Nextline 做早期用户研究时，我把一场访谈整理成了六步。先请对方回忆最近一次英文会议，再顺着一个具体片段往下问，弄清当时想说什么、实际怎么说、最后怎么解决。',
    },
  ],
  video: [{
    id: 'nextline', title: 'Nextline · 跨语种会议助手宣传片', duration: '00:20',
    cover: '/media/works/nextline.jpg', src: '/media/works/nextline.mp4',
    alt: 'Nextline 英文会议对话与建议回复 Let’s start with a small pilot.',
    caption: '一场英文会议里，从想好怎么答，到真的说出口。',
    description: '对方问，下周能上线吗？发言的人顿了顿，把「先小范围试试」这个念头写下来。接着，屏幕上出现了一句可以直接说出口的英文：“Let’s start with a small pilot.”',
  }, ...original.video],
  plugin: [...original.plugin, {
    id: 'monthly-check', title: 'monthly check', images: ['/media/works/monthly-check.png'],
    alt: 'Obsidian 的 12 月习惯打卡月历',
    caption: '把用荧光笔涂格子的习惯，带进 Obsidian 的月度笔记。',
    description: '我习惯月初在本子上写下想坚持的事，用两支荧光笔涂格子，记下哪天做了、哪天没做。可有时候想记一笔，本子和笔偏偏没带在身边。于是我把这页手账做进了 Obsidian。现在打开当月笔记，点一下日期，就能接着记。',
  }],
  article: [
    ...original.article.map(work => ({ ...work, group: work.type === '影评' ? 'reviews' : 'travel' })),
    {
      id: 'after-gaokao', group: 'life', title: '高考三年后，与18岁的自己对望',
      cover: '/media/works/after-gaokao.jpg',
      description: '高考前，我在操场上想知道未来的自己过得怎样。三年后，我从那张光荣榜和反复梦见的考场写起。',
      url: 'https://mp.weixin.qq.com/s/jSLPNVdJIJ8eOONE-dXleA',
    },
    {
      id: 'study-in-japan', group: 'life', title: '英专生的我为何选择去日本留学，又为何决定离开了',
      cover: '/media/works/study-in-japan.jpg',
      description: '原本只想去日本找老同学玩，后来真在那里留学了半年。直到在留卡被打孔，离开这件事才有了实感。',
      url: 'https://mp.weixin.qq.com/s/pcxjcsOl632qOe1-DB45jQ',
    },
  ],
  comic: original.comic.filter(work=>!['comic-agent-eyes','comic-harness'].includes(work.id)),
};
