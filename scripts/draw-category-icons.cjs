const fs = require('node:fs');
const path = require('node:path');
const {createCanvas,Path2D}=require(process.env.SUAN_CANVAS || 'C:/Users/Lenovo/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/@napi-rs/canvas');
const out=path.join(__dirname,'../dist/media/categories');
fs.mkdirSync(out,{recursive:true});
const scale=8;
function render(name,draw) {
  const canvas=createCanvas(32*scale,32*scale), g=canvas.getContext('2d');
  g.scale(scale,scale);
  g.lineJoin='round';g.lineCap='round';
  const grad=(y1,y2,...stops)=>{const paint=g.createLinearGradient(0,y1,0,y2);stops.forEach((color,i)=>paint.addColorStop(i/(stops.length-1),color));return paint;};
  function shape(d,fill,edge,width=.5){
    const p=new Path2D(d);
    if(fill){g.fillStyle=fill;g.fill(p);}
    if(edge){g.strokeStyle=edge;g.lineWidth=width;g.stroke(p);}
  }
  function rect(x,y,w,h,r,fill,edge,width=.5){
    g.beginPath();g.roundRect(x,y,w,h,r);g.fillStyle=fill;g.fill();
    if(edge){g.strokeStyle=edge;g.lineWidth=width;g.stroke();}
  }
  function disc(x,y,r,fill){g.beginPath();g.arc(x,y,r,0,2*Math.PI);g.fillStyle=fill;g.fill();}
  function lifted(fn){
    g.save();g.shadowColor='rgba(5,5,17,.42)';g.shadowBlur=scale*.8;g.shadowOffsetY=scale*.7;fn();g.restore();
  }
  draw({g,grad,shape,rect,disc,lifted});
  fs.writeFileSync(path.join(out,name+'.png'),canvas.toBuffer('image/png'));
}
render('web',({grad,shape,lifted})=>{
  const back='M2.4 8.1Q2.4 5.6 5 5.6H11.6Q12.7 5.6 13.5 6.5L15.4 8.1H26.9Q29.6 8.1 29.6 10.8V24.8Q29.6 26.9 27.4 26.9H4.8Q2.4 26.9 2.4 24.4Z';
  lifted(()=>shape(back,grad(5,23,'#b1b6ff','#6e71ca','#44479a'),'#7779d2'));
  shape('M3.1 10.3H28.8V14.8H3.1Z',grad(10,15,'#969bde','#555aab'));
  shape('M2.2 12.2Q2.2 10.8 3.9 10.8H28.2Q29.8 10.8 29.8 12.5V25.6Q29.8 27.6 27.6 27.6H4.5Q2.2 27.6 2.2 25.5Z',grad(11,28,'#818dff','#6878f2','#5b65d7'),'#515bc5',.45);
  shape('M4 11.25H28',null,'#a7afff',.65);
  shape('M4.7 26.85H27.3',null,'#4d57bd',.4);
});
render('workflow',({g,grad,rect,shape,disc,lifted})=>{
  g.save();g.translate(15,15);g.rotate(-.12);lifted(()=>rect(-11,-10,22,21,3,grad(-10,10,'#cfece5','#97beb7')));g.restore();
  lifted(()=>rect(3.2,9,25.3,18.1,3,grad(9,27,'#9ad0c3','#59a797','#418877'),'#71ae9e'));
  shape('M5.6 10.1H26',null,'#d1efe3',.6);
  shape('M9.2 19H15.1V14.5H22.3M15.1 19V22.8H22.3',null,'#e3fff2',1.15);
  rect(6.4,16.2,5.1,5,1,'#e8fff1');disc(22.6,14.5,2.1,'#ddf8e9');disc(22.6,22.7,2.1,'#c5f1d9');
});
render('video',({g,grad,rect,shape,lifted})=>{
  lifted(()=>rect(3.1,10.9,25.7,16.8,3,grad(11,28,'#ad738a','#8d4865','#67394d'),'#965a73'));
  shape('M13.4 15.5Q13.4 14.9 14.1 15.3L20 18.7Q20.7 19.1 20 19.6L14.1 23Q13.4 23.4 13.4 22.7Z','#fff1f4');
  g.save();g.translate(2.7,8.3);g.rotate(-.12);lifted(()=>rect(0,0,26,5.5,1.45,grad(0,6,'#edeeee','#b7b4bf')));
  for(const x of [2.3,10.5,18.7])shape(`M${x} .4h4l-2.8 4.7h-4Z`,'#4e4d58');
  g.restore();shape('M5.3 12.2H26.5',null,'#d29eac',.6);
});
render('plugin',({grad,shape,lifted})=>{
  const d='M4.2 10.5Q4.2 8.5 6.3 8.5H12Q11.2 7.2 11.3 6.1C11.6 2.1 18.6 2.3 18.8 6.1Q18.9 7.4 18 8.5H23.2Q25.1 8.5 25.1 10.3V15C26 14.4 26.9 14.4 27.7 14.6C31.6 15.6 30.6 21.8 27.3 21.7Q26 21.7 25.1 20.9V25.1Q25.1 27.4 23.1 27.4H17.4Q18.4 26.1 18.2 24.8C17.8 21.6 11.6 21.7 11.5 25Q11.4 26.3 12.3 27.4H6.5Q4.2 27.4 4.2 25.3Z';
  lifted(()=>shape(d,grad(4,28,'#e2ceff','#bc99e9','#936bc3'),'#926bb7',.75));
  shape('M5.1 15V11Q5.1 9.6 6.4 9.6H11.3M13 5.6Q13.6 4.4 15.1 4.4',null,'#f1e8ff',.8);
});
render('visual',({g,grad,rect,shape,disc,lifted})=>{
  g.save();g.translate(16,14);g.rotate(.14);lifted(()=>rect(-9.7,-10.7,19.6,21.3,1.9,grad(-11,10,'#fff','#d0d1d6'),'#d6d7de',.5));g.restore();
  lifted(()=>rect(2.7,10.4,24.1,17.9,2.5,grad(10,29,'#fff','#e5e6ed'),'#e0dfe4',.55));
  rect(4.2,12,21.1,14.7,1.3,grad(12,27,'#ffbf61','#ff9249'));
  disc(20.2,15.4,1.7,'#fff2c2');
  shape('M4.3 23.4L10.5 17.6Q11.1 17 11.7 17.7L16.2 22.1L19.1 19.6Q19.5 19.1 20.1 19.8L25.2 24.5V25.4Q25.2 26.7 24 26.7H5.6Q4.3 26.7 4.3 25.4Z',grad(18,27,'#8c85e9','#6268d9'));
});
render('article',({g,grad,rect,shape,lifted})=>{
  g.save();g.translate(15.9,16);g.rotate(.095);lifted(()=>rect(-9.3,-11.2,19.6,22.9,2.1,grad(-11,12,'#d7bf80','#aa8953')));g.restore();
  lifted(()=>rect(4.3,5.9,21.7,22.1,2.2,grad(6,28,'#fffcf0','#eadcbb'),'#e2d1a8'));
  rect(6.4,9,9.5,2.4,.6,'#ad8246');rect(6.4,13.3,6.7,6.4,.6,grad(13,20,'#d7ab66','#b58c54'));
  for(const y of [14,16.6,19.2])shape(`M15.2 ${y}H23.2`,null,'#96876c',.8);
  shape('M6.6 22.3H23M6.6 24.7H17.9',null,'#b1a38a',.85);
});
render('comic',({g,grad,rect,shape,disc,lifted})=>{
  g.save();g.translate(15.5,15.2);g.rotate(-.11);lifted(()=>rect(-10.5,-10,22,20.3,2.5,grad(-10,10,'#b8d3de','#808eae')));g.restore();
  lifted(()=>rect(4.5,8.3,24.1,19.4,2.4,grad(8,28,'#fffaec','#dedbd1'),'#dad6ce'));
  rect(6,9.9,9.5,8.3,.7,grad(10,18,'#f4c678','#e7ad5e'));rect(16.8,9.9,10.1,8.3,.7,grad(10,18,'#9cb8d7','#8199be'));
  rect(6,19.5,20.9,6.4,.7,grad(20,26,'#d9a2a2','#bf858c'));
  shape('M18.6 12.2Q19.2 11.2 22 11.3Q25.8 11.2 25.7 13.3Q25.5 15 22 15L20.3 16.4L20.5 14.9Q18.1 14.5 18.6 12.2Z','#fffff1');
  disc(12.6,12.8,1.3,'#fff3c8');
});
