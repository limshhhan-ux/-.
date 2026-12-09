import { profile, experienceGroups, capabilities, categories, campusReports } from '../dist/content.js';
import { portfolioWorks } from '../dist/catalogue.js';

const invites = [
  ['tide','潜进海里，看看光从水面落进水下的样子。'],
  ['grass','轻轻拂过草地，听草叶的沙沙声。'],
  ['dusk-orbit','开着小飞船贴近空间站，再切到座舱看一眼。'],
];
const playable = invites.map(([id,invitation])=>{
  const work = portfolioWorks.web.find(item=>item.id===id);
  return '['+work.title+']('+work.url+') · '+invitation;
});
export const authorFacts = {
  identity: { name:profile.name, nickname:profile.nickname, englishName:profile.englishName, pronouns:'女性。她，舒涵，大蒜。English: she/her.' },
  portfolio:'[蒜的完整作品集](https://suan-desktop.pages.dev/)',
  introduction:profile.introduction, education:[profile.education,profile.educationDetail,...profile.languages],
  experience:experienceGroups.map(group=>({title:group.title,entries:group.entries.map(({certificate,...entry})=>entry)})),
  career:'首选 AI 产品运营。她也考虑产品运营、增长运营、用户运营、内容运营及品牌市场，认真考虑 AI 公司之外的机会。',
  salary:'她期望薪资在五位数区间，具体可以和她聊。',
  favourites:'海底潜游是舒涵自己最满意的作品之一。', playable, capabilities,
  works:categories.map(({id,label})=>({category:label,items:portfolioWorks[id].map(({title,alt,description,url})=>({title:title||alt,description,url}))})),
  interests:profile.interests, travel:profile.travel, campus:campusReports,
  contact:{wechat:profile.wechat,email:profile.email,newsletter:profile.newsletter},
};
