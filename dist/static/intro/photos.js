// 照片沿用用户原文件，未裁切、重编码或替换。直接顺序翻阅，不再分类。
// 曼谷 Siam 照片在附件中出现两次且 SHA-256 完全相同，相册只保留一次。
export const photos = [
  {
    id: 'chimgan',
    src: new URL('./assets/chimgan-mountains.jpg', import.meta.url).href,
    caption: '乌兹别克斯坦Chimgan山区',
    width: 4032,
    height: 2688,
  },
  {
    id: 'northern-starbucks',
    src: new URL('./assets/northern-starbucks.jpg', import.meta.url).href,
    caption: '韩国最北星巴克瞭望朝鲜(耍酷中)',
    width: 4032,
    height: 3024,
  },
  {
    id: 'khuvsgul',
    src: new URL('./assets/khuvsgul-lake.jpg', import.meta.url).href,
    caption: '蒙古北部库苏古尔湖边',
    width: 2816,
    height: 2112,
  },
  {
    id: 'siam',
    src: new URL('./assets/bangkok-siam.jpg', import.meta.url).href,
    caption: '曼谷Siam商圈',
    width: 1438,
    height: 1080,
  },
  {
    id: 'saigon',
    src: new URL('./assets/saigon-green-drink.jpg', import.meta.url).href,
    caption: '越南胡志明市喝科技小饮料',
    width: 1440,
    height: 1080,
  },
  {
    id: 'maisan',
    src: new URL('./assets/maisan-climb.jpg', import.meta.url).href,
    caption: '韩国全罗北道攀登马耳山',
    width: 960,
    height: 1280,
  },
  {
    id: 'wakasa',
    src: new URL('./assets/wakasa-japan.jpg', import.meta.url).href,
    // 地点小字采用用户提供的说法，不根据神社画面自行推测具体地标。
    caption: '日本福井县若狭市彩虹步道',
    width: 1440,
    height: 1080,
  },
  {
    id: 'seagulls',
    src: new URL('./assets/vladivostok-seagulls.jpg', import.meta.url).href,
    caption: '俄罗斯海参崴偷拍海鸥',
    width: 1080,
    height: 810,
  },
  {
    id: 'sevan',
    src: new URL('./assets/lake-sevan.jpg', import.meta.url).href,
    caption: '亚美尼亚塞凡湖边比剪刀手',
    width: 1002,
    height: 779,
  },
  {
    id: 'night-border',
    src: new URL('./assets/georgia-night-border.jpg', import.meta.url).href,
    caption: '在凌晨的格鲁吉亚边境过边检',
    width: 1279,
    height: 1705,
  },
  {
    id: 'street-cats',
    src: new URL('./assets/baku-street-cats.jpg', import.meta.url).href,
    caption: '收集阿塞拜疆巴库街头的小猫咪',
    width: 1080,
    height: 1440,
  },
];
