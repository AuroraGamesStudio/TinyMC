// obfuscated
"use strict";const Cosmetics=(()=>{const t=[{id:"hat:straw",kind:"hat",name:"草帽"},{id:"hat:tophat",kind:"hat",name:"礼帽"},{id:"hat:crown",kind:"hat",name:"皇冠"},{id:"pet:snowman",kind:"pet",name:"小雪人"},{id:"pre:potato",kind:"pre",name:"猫猫前缀"},{id:"cape:penguin",kind:"cape",name:"企鹅披风"},{id:"cape:penguinwalk",kind:"cape",name:"企鹅披风（动态）"},{id:"cape:goldapple",kind:"cape",name:"金苹果披风"},{id:"pet:lantern",kind:"pet",name:"灯笼小精灵",how:["更新公告的礼物"]},{id:"hat:chef",kind:"hat",name:"厨师帽",how:["第一次打开「模组」下载界面就送","点一下去模组界面"],go:"mods"},{id:"cape:smeltery",kind:"cape",name:"冶炼炉披风",how:["即将推出"]},{id:"cape:fireworks",kind:"cape",name:"烟花夜空披风",how:["加入股东名单就送（关注 UP 主后就能加入）","点一下去股东名单"],go:"shareholders"},{id:"cape:whalesong",kind:"cape",name:"星海鲸歌披风",how:["「感谢 450 万次游玩」礼包：关注 UP 主就能领","点一下去领取"],go:"thanks450"},{id:"cape:auroranight",kind:"cape",name:"极光披风",how:["「感谢 450 万次游玩」礼包：关注 UP 主就能领","点一下去领取"],go:"thanks450"},{id:"pet:cloudwhale",kind:"pet",name:"云鲸",how:["「感谢 450 万次游玩」礼包：关注 UP 主就能领","点一下去领取"],go:"thanks450"},{id:"pet:chest",kind:"pet",name:"宝箱",how:["搜打撤图鉴总进度达到 75% 领取","在搜打撤大厅的图鉴里领取"]},{id:"cape:coinchest",kind:"cape",name:"金币宝箱披风",how:["搜打撤图鉴总进度达到 100% 领取","在搜打撤大厅的图鉴里领取"]},{id:"cape:frost",kind:"cape",name:"霜华 · 冰晶披风",how:["圣诞签到活动免费领取"]},{id:"hat:frostxmas",kind:"hat",name:"圣诞帽",how:["圣诞签到活动免费领取"]},{id:"pet:snowfox",kind:"pet",name:"霜华 · 雪狐",how:["圣诞签到活动免费领取"]},{id:"pre:cat",kind:"pre",name:"猫猫头衔",how:["活动中心连续签到第 14 天领取"]},{id:"pet:catbug",kind:"pet",name:"猫猫虫（咖波）",how:["活动中心连续签到第 1 天领取"]},{id:"pet:kitten",kind:"pet",name:"小橘猫",how:["活动中心连续签到第 2 天领取"]},{id:"pet:bunny",kind:"pet",name:"雪团兔",how:["活动中心连续签到第 3 天领取"]},{id:"pet:duck",kind:"pet",name:"小黄鸭",how:["活动中心连续签到第 4 天领取"]},{id:"pet:fox",kind:"pet",name:"小狐狸",how:["活动中心连续签到第 5 天领取"]},{id:"pet:panda",kind:"pet",name:"熊猫团子",how:["活动中心连续签到第 7 天领取"]},{id:"pet:dino",kind:"pet",name:"小恐龙",how:["活动中心连续签到第 8 天领取"]},{id:"pet:jelly",kind:"pet",name:"果冻史莱姆",how:["活动中心连续签到第 9 天领取"]},{id:"pet:jellyfish",kind:"pet",name:"小水母",how:["活动中心连续签到第 11 天领取"]},{id:"pet:star",kind:"pet",name:"星星精灵",how:["活动中心连续签到第 12 天领取"]},{id:"pet:deepseek",kind:"pet",name:"大肥鱼（DeepSeek）",how:["B站 Toy 充电解锁（12 元档）","获得宠物后自动解锁 AI 大肥鱼"]}],info=e=>t.find(t=>t.id===e)||null,owned=()=>"undefined"!=typeof Account&&Account.loggedIn&&Account.data?Account.data.super?[...new Set([...t.map(t=>t.id),...Account.data.owned||[]])]:Array.isArray(Account.data.owned)?Account.data.owned:[]:[],mode=t=>{if(self.POTATO){const e=t&&t.ui&&t.ui.screen,o=self.XZ;return e&&o&&o.LadderScreen&&e instanceof o.LadderScreen?"all":"mine"}return t&&t.settings&&t.settings.cosShow||"all"};function shown(t,e,o){if(o&&o.inv)return!0;const n=mode(t);return"all"===n||"mine"===n&&!!t&&e===t.player}function lookOf(t,e){if(t&&e===t.player){const t="undefined"!=typeof Skins&&Skins.preview()||"undefined"!=typeof Account&&Account.data&&Account.data.skin||null;if(!t)return null;const e=owned(),ok=o=>t[o]&&e.includes(o+":"+t[o])?t[o]:null;return{hat:ok("hat"),pet:ok("pet"),pre:ok("pre")}}return e&&e.look||t&&t.net&&t.net.looks&&e&&e.name&&t.net.looks.get(e.name)||null}const hasKey=(t,e)=>!!e&&Object.prototype.hasOwnProperty.call(t,e),worn=(t,e,o)=>{const n=lookOf(t,e),a=n&&n[o];return hasKey("hat"===o?c:"pet"===o?h:C,a)?a:null};const hash=(t,e,o)=>{const n=43758.5453*Math.sin(12.9898*t+78.233*e+37.719*o);return n-Math.floor(n)},e={top:1,bottom:2,front:3,back:4,left:5,right:6},o="#ECBF57",n="#D8B45E",a=["DDDDDDDL","DDLLLLLD","DLLDDDDD","DLDLLLLD","DDDDLDLD","DDLLLDDD","DDDLDLDD","DDDDDDLL"],straw=(t,e)=>(t+e)%2?n:o,r="#1C1C22",s="#F2C94C",i="#FFE27A",l="#C8961E",c={straw:[{name:"head",pivot:[0,24,0],boxes:[[-7,5,-7,14,1,14,0,(t,e,o)=>"bottom"===t?(e+o)%2?"#B8954A":"#A8873F":straw(e,o)],[-4,6,-4,8,4,8,.65,(t,r,s)=>"top"===t?"L"===a[s][r]?o:n:"bottom"===t?n:2===s?(7*r+e[t])%3?"#8A1E1E":"#701515":straw(r,s)]]}],tophat:[{name:"head",pivot:[0,24,0],boxes:[[-6,8.6,-6,12,1,12,0,(t,e,o,n)=>"bottom"===t?"#141418":"top"===t?0===e||0===o||e===n-1||o===n-1?"#2A2A33":"#1A1A20":"#24242C"],[-3.5,9.6,-3.5,7,7,7,0,(t,e,o)=>"top"===t?(e+o)%4?"#26262E":"#2E2E38":"bottom"===t?r:5===o?"#9A1A2C":6===o?"#7A1020":1===e?"#34343F":r]]}],crown:[{name:"head",pivot:[0,24,0],boxes:(()=>{const band=t=>(e,o,n,a)=>{if("top"===e)return i;if("bottom"===e)return l;const r=a/2;return"front"!==e&&"back"!==e||!t||o!==r-1&&o!==r?"front"!==e&&"back"!==e||!t||1!==o&&o!==a-2?"left"!==e&&"right"!==e||t||o!==r-1&&o!==r?0===n?i:s:"#2FC46A":n?"#3A6AE0":i:"#E0303A"},pt=(t,e,o,n,a)=>"top"===t?"#FFF2A0":0===o&&a>1?i:s,t=[[-5,7.5,-5,10,2,1,0,band(!0)],[-5,7.5,4,10,2,1,0,band(!0)],[4,7.5,-4,1,2,8,0,band(!1)],[-5,7.5,-4,1,2,8,0,band(!1)]];for(const[e,o]of[[-5,-5],[4,-5],[-5,4],[4,4]])t.push([e,9.5,o,1,1,1,0,pt]);for(const[e,o]of[[-.5,-5],[-.5,4],[4,-.5],[-5,-.5]])t.push([e,9.5,o,1,2,1,0,pt]);return t})()}],chef:[{name:"head",pivot:[0,24,0],boxes:[[-4,6,-4,8,3,8,.7,(t,e,o,n,a)=>"top"===t?"#FFFFFF":"bottom"===t?"#D4D4DE":"front"===t&&1===o&&2===e?"#5DAA3C":"front"===t&&(0===o&&3===e||1===o&&3===e||2===o&&2===e)?0===o?"#7CC456":"#3E8A2A":o===a-1?"#E2E2EA":e%2?"#EEEEF4":"#FFFFFF"],[-6,9.2,-6,12,4,12,0,(t,e,o,n,a)=>"bottom"===t?0===e||0===o||e===n-1||o===n-1?"#C8C8D4":"#D8D8E2":"top"===t?hash(e,o,3)>.8?"#F1F1F6":"#FFFFFF":o===a-1?"#DEDEE8":e%3==1?"#ECECF3":"#FFFFFF"],[-4.5,13.2,-4.5,9,2,9,0,(t,e,o,n,a)=>"bottom"===t?"#E0E0E8":"top"===t?hash(e,o,5)>.85?"#F2F2F7":"#FFFFFF":e%3==1?"#EEEEF4":"#FFFFFF"]]}]},snowPx=(t,o,n)=>"bottom"===t?"#C5D0DE":hash(o,n,e[t])>.86?"#DCE5F0":hash(o,n,e[t]+9)>.9?"#FFFFFF":"#F2F6FC",p="#26262C",scarf=(t,e,o)=>(e+o)%3==0?"#A82828":"#D23A3A",twig=(t,e)=>e%2?"#5A3C22":"#6B4A2B",h={snowman:[{name:"body",pivot:[0,0,0],boxes:[[-3.5,0,-3.5,7,6,7,0,(t,e,o)=>"front"!==t||3!==e||1!==o&&3!==o?snowPx(t,e,o):p],[-3,6,-3,6,1,6,0,scarf],[1,3.5,-4.5,1,3,1,0,scarf]]},{name:"head",parent:"body",pivot:[0,7,0],boxes:[[-2.5,0,-2.5,5,5,5,0,(t,e,o)=>"front"===t&&(1===o&&(1===e||3===e)||3===o&&(1===e||3===e)||4===o&&2===e)?p:snowPx(t,e,o+7)],[-.5,2,-4.5,1,1,2,0,t=>"front"===t?"#D9661A":"#F08A24"]]},{name:"rarm",parent:"body",pivot:[3.5,4.5,0],boxes:[[0,-.5,-.5,3,1,1,0,twig]]},{name:"larm",parent:"body",pivot:[-3.5,4.5,0],boxes:[[-3,-.5,-.5,3,1,1,0,twig]]}]},f="#3E3E48",d="#585864";h.lantern=[{name:"body",pivot:[0,0,0],boxes:[[-3,0,-3,6,1,6,0,(t,e,o,n)=>"top"===t?"#2C2C34":0===e||e===n-1?d:f],[-2.5,1,-2.5,5,5,5,0,(t,e,o,n,a)=>{if("top"===t||"bottom"===t)return f;if(0===e||e===n-1)return d;if("front"===t&&2===o&&(1===e||3===e))return"#4A2A08";if("front"===t&&3===o&&2===e)return"#B8601A";if("front"===t&&3===o&&(1===e||3===e))return"#FFB08A";return Math.abs(e-(n-1)/2)<1&&o>=2?"#FFF4C8":0===o||o===a-1?"#FFC24A":"#FFDF86"}],[-3,6,-3,6,1,6,0,(t,e,o,n)=>"bottom"===t?"#2C2C34":0===e||e===n-1?d:f],[-2,7,-2,4,1,4,0,t=>"top"===t?d:f]]},{name:"handle",parent:"body",pivot:[0,8,0],boxes:[[-1.5,0,-.5,1,2,1,0,()=>d],[.5,0,-.5,1,2,1,0,()=>d],[-1.5,2,-.5,3,1,1,0,()=>f]]}];const F=(()=>{const hs=(t,e,o)=>{const n=43758.5453*Math.sin(12.9898*t+78.233*e+37.719*o);return n-Math.floor(n)},t={shut:!1},e="#3F6FE0",o="#5B8DF2",n="#4C7DE8",a="#5E90F0",r="#86B0F5",s="#D6E7FD",i="#C2DAFA",l="#A9C8F4",c="#18203F",p="#FFFFFF",h="#2B4AA6",f="#2A458F",d="#F5A3BC",F="#2C4FB0",E="#A8F0FF",W="#FFF3B4",m="#4472E0",u="#7FA8F2",b="#3560CC",M="#FFFFFF",D="#EAF2FD",A="#CFDFF6",C="#B4CAEC",w="#E6FAFF",L="#9FE4FF",box=(t,e,o,n,a,r,s,i)=>{const l=[e,o,n,a,r,s,0,null];return l[7]=(e,o,n)=>{const a=((t,e,o,n)=>{const a=t[0],r=t[1],s=t[2],i=t[3],l=t[4],c=t[5];return"front"===e?[a+i-o-.5,r+l-n-.5,s]:"back"===e?[a+o+.5,r+l-n-.5,s+c]:"right"===e?[a+i,r+l-n-.5,s+c-o-.5]:"left"===e?[a,r+l-n-.5,s+o+.5]:"top"===e?[a+i-o-.5,r+l,s+c-n-.5]:[a+i-o-.5,r,s+n+.5]})(l,e,o,n);return i(a[0]+t[0],a[1]+t[1],a[2]+t[2],e)},l},y=[[-2.5,-4.5,0],[2.5,-1.5,1],[-1.5,.5,0],[3.5,-5.5,0],[.5,2.5,0],[-3.5,-1.5,1],[1.5,5.5,0],[-.5,-6.5,1]],skin=(m,u,b,M)=>{const D=Math.abs(m),A=((t,e)=>Math.abs(t)+e+10)(m,b);if(b<-5&&"top"!==M&&"bottom"!==M){if(A>=5&&A<9&&u>=5&&u<8)return t.shut?u>=6&&u<7?h:n:A<7&&u>=7?p:c;if(A>=9&&A<12&&u>=4&&u<5)return d;if(b<=-9.9&&(D<2&&u>=4&&u<5||D>=2&&D<3&&u>=5&&u<6))return f}const C=b<-6?4:b<4?3.6:3;if("bottom"===M||u<C)return b<1&&("bottom"===M||"front"===M)&&(Math.abs(D-1.5)<.1||Math.abs(D-3.5)<.1)?l:u<1&&"bottom"!==M?i:s;if(u<C+1)return r;if("top"===M){if(Math.abs(m)<1&&b>-3.6&&b<-2.4&&u>12.5)return F;for(const t of y)if(Math.abs(m-t[0])<.1&&Math.abs(b-t[1])<.1)return t[2]?W:E;return b<-4&&m>.9&&m<3.5&&u>11.5&&b>-6.6?o:hs(m,b,3)>.86?n:e}return u>=9?hs(m+u,b,5)>.8?e:n:u>=6||hs(m+u,b,6)>.75?n:a},stalk=(t,o,a,r)=>"bottom"===r?s:"top"===r?hs(t,a,3)>.86?n:e:n,fluke=(t,e,o,n)=>Math.abs(t)>5.5?"bottom"===n?m:b:"bottom"===n?u:m,fin=(t,e,o,n)=>"bottom"===n?u:Math.abs(t)>10?b:m,cloud=(t,e,o,n)=>"bottom"===n?C:"top"===n?hs(t,o,8)>.82?D:M:e<-3.2?A:e<-1.8?D:M,water=(t,e,o,n)=>"top"===n||hs(t+o,e,4)>.5?w:L,R=[0,0,0],g=[0,6,7],B=[0,10.5,15.5],x=[-6.5,3.5,-2.5],G=[6.5,3.5,-2.5],k=[0,0,-1],v=[1.5,-2.5,5.5],K=[0,13,-3],on=(t,e,o,n,a,r,s,i)=>box(R,e+t[0],o+t[1],n+t[2],a,r,s,i),T=[{name:"body",pivot:R,boxes:[box(R,-7,3,-7,14,6,11,skin),box(R,-6,2,-8,12,8,13,skin),box(R,-6,1,-6,12,10,9,skin),box(R,-5,1,-8,10,10,13,skin),box(R,-4,0,-7,8,12,10,skin),box(R,-5,2,-9,10,8,16,skin),box(R,-4,3,-10,8,6,19,skin),box(R,-3,1,-9,6,10,15,skin),box(R,-3,1,-6,6,12,8,skin),on(k,-5,-3,-5,10,2,9,cloud),on(k,-7,-3.5,-6,5,4,4,cloud),on(k,2,-3.5,0,5,4,5,cloud),on(k,2,-2.5,-5,4,3,3,cloud),on(k,-6,-2.5,1,4,3,3,cloud),on(k,-3,-5,-3,6,2,5,cloud),on(v,-1.5,-1,-1.5,3,2,3,cloud),on(v,-1,-1.5,-1,2,3,2,cloud)]},{name:"tail",parent:"body",pivot:g,boxes:[box(g,-3,-2.5,0,6,5,4,stalk),box(g,-2,-.5,3,4,4,4,stalk),box(g,-1.5,2,6,3,3,3,stalk)]},{name:"fluke",parent:"tail",pivot:(S=B,P=g,[S[0]-P[0],S[1]-P[1],S[2]-P[2]]),boxes:[box(B,-2,-1,-1,4,2,3,fluke),box(B,-4,-1,1,8,2,3,fluke),box(B,-7,-.5,3,5,2,3,fluke),box(B,2,-.5,3,5,2,3,fluke),box(B,-8,0,5,3,2,3,fluke),box(B,5,0,5,3,2,3,fluke)]},{name:"finl",parent:"body",pivot:x,boxes:[box(x,-3,-.5,-1.5,3,1,3,fin),box(x,-5,-.5,-.5,3,1,3,fin)]},{name:"finr",parent:"body",pivot:G,boxes:[box(G,0,-.5,-1.5,3,1,3,fin),box(G,2,-.5,-.5,3,1,3,fin)]},{name:"sp0",parent:"body",pivot:K,boxes:[box(K,-.5,-4,-.5,1,4,1,water)]},{name:"sp1",parent:"body",pivot:K,boxes:[box(K,-.5,-1,-.5,1,1,1,water),box(K,1,-2.6,.5,1,1,1,water)]},{name:"sp2",parent:"body",pivot:K,boxes:[box(K,-.5,-1,-.5,1,1,1,water),box(K,-2,-2.4,-1.5,1,1,1,water)]}];var S,P;const shares=(t,e)=>{for(let o=0;o<3;o++){const n=(o+1)%3,a=(o+2)%3;if(!(Math.min(t[n]+t[n+3],e[n]+e[n+3])-Math.max(t[n],e[n])<=1e-6||Math.min(t[a]+t[a+3],e[a]+e[a+3])-Math.max(t[a],e[a])<=1e-6)&&(Math.abs(t[o]-e[o])<1e-6||Math.abs(t[o]+t[o+3]-e[o]-e[o+3])<1e-6))return!0}return!1},apart=t=>{const e=[];t.forEach((o,n)=>{let a=0;for(;t.some((t,r)=>r<n&&e[r]===a&&shares(t,o));)a++;e.push(a),o[6]=.08*a})};for(const t of T)apart(t.boxes);const soft=(t,e,o,n,a)=>(r,s,i)=>{for(let l=s||0,c=void 0===i?r.length:i;l<c;l+=8){let s=(16*r[l]-t[0])/e[0],i=(16*r[l+1]-t[1])/e[1],c=(16*r[l+2]-t[2])/e[2];const p=Math.hypot(s,i,c)||1;s/=p,i/=p,c/=p;let h=r[l+5]*(1-o)+s*o,f=r[l+6]*(1-o)+i*o,d=r[l+7]*(1-o)+c*o;const F=Math.hypot(h,f,d)||1;h/=F,f/=F,d/=F;const E=Math.min(1,Math.max(0,n+(1-n)*Math.max(0,f)-a*Math.max(0,-f))),W=Math.hypot(h,d),m=W>1e-4?Math.sqrt(1-E*E)/W:0;r[l+5]=W>1e-4?h*m:Math.sqrt(1-E*E),r[l+6]=E,r[l+7]=d*m}},_=soft([0,0,0],[1,1,1],.5,.85,0),I=soft([0,6.5,-1],[7,6.5,9],.85,.42,.06),U=soft([k[0],k[1]-2,k[2]],[7,3,6],.8,.52,.18),O=soft(v,[2,2,2],.8,.52,.18),H={body:t=>{const e=1728,o=2880;I(t,0,e),U(t,e,o),O(t,o,3264)},tail:soft([0,1,4],[3,3,6],.7,.42,.06),fluke:soft([0,0,3],[8,2,5],.35,.4,.05),finl:soft([-3,0,0],[4,1,3],.35,.4,.05),finr:soft([3,0,0],[4,1,3],.35,.4,.05),sp0:_,sp1:_,sp2:_};for(const t of T)H[t.name]&&(t.post=H[t.name]);const N=[[0,0,0],[.9,.25,0],[-.75,-.5,.1]],Y={hidden:!0},J=["sp0","sp1","sp2"],z=[{t:[0,0,0]},{t:[0,0,0]},{t:[0,0,0]}],X={body:{t:[0,0,0],rz:0,rx:0},tail:{rx:0},fluke:{rx:0},finl:{rz:0,ry:0},finr:{rz:0,ry:0},sp0:Y,sp1:Y,sp2:Y,_tex:null};return{parts:T,pose:function pose(t,e){const o=e/1e3+(t?t.ph||(t.ph=60*Math.random()):0),n=t?Math.min(1,.22*(t.speed||0)):0,a=t&&t.bank||0,r=Math.floor(o/4.1),s=o-4.1*r,i=.5+3*hs(r,1,7),l=s>i&&s<i+.13||hs(r,2,7)>.65&&s>i+.27&&s<i+.4,c=Math.floor(o/10.5),p=(o-10.5*c-(1.2+6*hs(c,3,7)))/1.3,h=p>-.12&&p<1,f=2.3+2.4*n,d=Math.sin(o*f),F=Math.sin(2.1*o),E=.22*Math.sin(2.1*o+1.2)-.25*n,W=h?p<0?.012*-Math.sin((p+.12)/.12*Math.PI/2):.02*Math.sin(Math.min(1,3*p)*Math.PI)-(p<.05?.012*(1-p/.05):0):0,m=X,u=m.body;u.t[1]=W,u.rz=.05*Math.sin(1.1*o)+a,u.rx=.045*Math.sin(1.55*o)-.13*n,m.tail.rx=d*(.2+.08*n)-.1,m.fluke.rx=Math.sin(o*f-1.1)*(.36+.1*n)-.42,m.finl.rz=.38+.24*F,m.finl.ry=E,m.finr.rz=-.38-.24*F,m.finr.ry=-E;for(let t=0;t<3;t++){const e=N[t],o=(p-e[2])/(1-e[2]-(t?0:.25));if(!h||o<=0||o>=1){m[J[t]]=Y;continue}const n=z[t],a=n.t;a[0]=e[0]*o*.24,a[1]=t?4*o*(1-o)*(.26+t%2*.06)-.06*o:.3*Math.sin(o*Math.PI),a[2]=e[1]*o*.24,m[J[t]]=n}return m._tex=l||h&&p<.75?"shut":null,m},SIZE:.36,WAIST:.95,alts:{names:["shut"],set(e){t.shut="shut"===e}}}})();h.cloudwhale=F.parts;const E=(()=>{const hs=(t,e,o)=>{const n=43758.5453*Math.sin(12.9898*t+78.233*e+37.719*o);return n-Math.floor(n)},t="#84522A",e="#2E1A0C",o="#F2C94C",n="#FFE27A",a="#C8961E",r="#24140A",s="#FFD23A",i="#F0B62E",l="#FFF0A8",c={top:1,bottom:2,front:3,back:4,left:5,right:6},wood=(e,o,n)=>hs(e,o,n)>.82?t:o%2?"#9A622E":"#AC7038",foot=t=>"top"===t?o:"bottom"===t?"#9A6E14":a,coin=(t,e,o)=>"front"===t||"back"===t?0===e&&0===o?l:1===e&&1===o?i:s:a,COIN=()=>[[-1,-1,-.5,2,2,1,-.22,coin]],p=[{name:"body",pivot:[0,0,0],boxes:[[-5,1,-3.5,10,5,7,0,(t,s,i,l,p)=>{if("bottom"===t)return e;if("top"===t)return 0===s||0===i||s===l-1||i===p-1?o:e;if(0===i)return n;if(i===p-1)return a;if(0===s||s===l-1)return 2===i?n:o;if("front"===t){if((4===s||5===s)&&i<=2)return 1===i?r:2===i?a:o;if(!(2!==s&&7!==s||1!==i&&2!==i))return r}return"left"!==t&&"right"!==t||2!==i||3!==s&&4!==s?wood(s,i,c[t]):a}],[-4,5,-2.5,8,2,5,-.3,(t,e,o)=>"top"===t?hs(e,o,9)>.72?l:hs(e,o,4)>.42?s:i:(e+o)%2?i:a]]},{name:"lid",parent:"body",pivot:[0,6,3.5],boxes:[[-5,0,-7,10,2,7,.04,(t,e,r,s,i)=>"bottom"===t?0===e||0===r||e===s-1||r===i-1?a:e%2?"#7A1E30":"#641828":"top"===t?0===e||e===s-1||e===s/2-1||e===s/2?o:wood(e,r,7):r===i-1?"front"!==t||e!==s/2-1&&e!==s/2?o:n:0===e||e===s-1?o:wood(e,r,c[t]+3)],[-4,2,-6,8,1,5,0,(a,r,s,i)=>"bottom"===a?e:"top"===a?r===i/2-1||r===i/2?n:wood(r,s,8):"front"!==a&&"back"!==a||r!==i/2-1&&r!==i/2?t:o]]},{name:"ff",parent:"body",pivot:[0,1,-2.5],boxes:[[-5,-1,-1,2,1,2,0,foot],[3,-1,-1,2,1,2,0,foot]]},{name:"fb",parent:"body",pivot:[0,1,2.5],boxes:[[-5,-1,-1,2,1,2,0,foot],[3,-1,-1,2,1,2,0,foot]]},{name:"c0",parent:"body",pivot:[0,6.4,-.6],boxes:COIN()},{name:"c1",parent:"body",pivot:[0,6.4,-.6],boxes:COIN()}],h={hidden:!0},f=[{t:[0,0,0],ry:0},{t:[0,0,0],ry:0}],d=["c0","c1"],F={body:{rx:0,rz:0},lid:{rx:0},ff:{rx:0},fb:{rx:0},c0:h,c1:h};return{parts:p,pose:function pose(t,e){const o=e/1e3,n=F;let a=0,r=0,s=-1,i=1,l=!1;if(t&&t.hopAmt>.03){const e=Math.abs(Math.sin(t.hop));a=t.hopAmt*Math.pow(e,1.2),r=e*t.hopAmt,s=t.hop/Math.PI/2,i=t.hopAmt,l=!0}else if(t&&t.wave>0){const e=Math.min(1,Math.max(0,1-t.wave/1.2));a=.9*Math.abs(Math.sin(e*Math.PI*2)),s=e}else if(t){const t=Math.floor(o/6.3),e=(o-6.3*t-1-4*hs(t,2,5))/.9;e>0&&e<1&&(a=.3*Math.sin(e*Math.PI))}else{const t=o%3.2/3.2/.44;if(t<1){const e=Math.abs(Math.sin(t*Math.PI*3));a=Math.pow(e,1.2),r=.6*e,s=1.5*t+2*Math.floor(o/3.2),l=!0}}n.lid.rx=1.15*a,n.ff.rx=.75*-r,n.fb.rx=.75*r,n.body.rx=.07*-a,n.body.rz=.02*Math.sin(2.1*o);for(let t=0;t<2;t++){if(s<0||t&&!l){n[d[t]]=h;continue}const e=s+.5*t,o=Math.floor(e),a=e-o;if(a<.05||a>.95){n[d[t]]=h;continue}const r=f[t],c=r.t;c[0]=.34*(hs(o,t,3)-.5)*a,c[1]=4*a*(1-a)*(.5+.2*hs(o,t,4))*i,c[2]=-.1*a*hs(o,t,5),r.ry=9.5*a+1.3*t,n[d[t]]=r}return n}}})();h.chest=E.parts;const W=(()=>{const h3=(t,e,o)=>{const n=43758.5453*Math.sin(12.9898*t+78.233*e+37.719*o);return n-Math.floor(n)},t={top:1,bottom:2,front:3,back:4,left:5,right:6},e="#D42A2A",o="#E84A4A",fur=e=>(o,n,a)=>"bottom"===o?"#D2D2DA":h3(n,a,e+t[o])>.78?"#ECECF1":"#FFFFFF",cloth=t=>(n,a,r,s,i)=>"bottom"===n?"#8A1518":"top"===n?h3(a,r,t)>.8?e:o:0===a?o:a===s-1||r===i-1?"#B01E22":e,n=[{name:"head",pivot:[0,24,0],boxes:[[-4.5,6,-4.5,9,2,9,.3,fur(1)],[-4,8,-4,8,2,8,0,cloth(1)],[-3,10,-3,6,2,6,0,cloth(2)],[-2,12,-2,4,2,4,0,cloth(3)],[1,13,-1,4,2,2,0,cloth(4)],[4,11.4,-1,2,2,2,0,cloth(5)],[3.5,8.8,-1.5,3,3,3,.1,fur(4)]]}],a="#F7FBFF",r="#E3EEF9",s="#CCDDEE",i="#8CC8F5",l="#5BA6E8",c="#BFE0FA",coat=e=>(o,n,i,l,c)=>"bottom"===o?s:"top"!==o&&i===c-1||h3(n,i,e+t[o])>.86?r:a,ear=t=>"front"===t?c:a,tip=t=>"bottom"===t?l:i,leg=(t,e,o,n,r)=>"bottom"===t?l:"top"!==t&&o===r-1?i:a,p=[{name:"body",pivot:[0,0,0],boxes:[[-2,3,-4,4,4,8,0,(t,e,o,n,s)=>{if("top"===t)return 1===e||2===e?h3(e,o,2)>.7?c:r:a;if(("left"===t||"right"===t)&&8===n){const t=Math.abs(e-4),n=Math.abs(o-1);if(0===t&&0===n)return i;if(1===t&&1===n)return c}return coat(1)(t,e,o,n,s)}],[-2.5,3.4,-5,5,4,2,0,coat(3)],[-.5,4,-5.5,1,1,1,0,(t,e,o)=>"front"===t?"#9AF4FF":"#5FD6F4"]]},{name:"head",parent:"body",pivot:[0,7.6,-4.4],boxes:[[-3,-1.5,-4,6,5,4,0,(t,e,o,n,s)=>"front"===t?2!==o||1!==e&&4!==e?0!==o||2!==e&&3!==e?4===o?r:a:i:"#2A78D2":coat(4)(t,e,o,n,s)],[-1,-1.5,-5.8,2,2,2,0,(t,e,o)=>"front"===t?0===o?"#2B3B57":r:"bottom"===t?s:a],[-4,-1.5,-3,1,2,2,0,coat(8)],[3,-1.5,-3,1,2,2,0,coat(9)],[-3,3.5,-1.6,2,2,1,0,ear],[1,3.5,-1.6,2,2,1,0,ear],[-2.8,5.5,-1.6,1,1,1,0,tip],[1.8,5.5,-1.6,1,1,1,0,tip]]},{name:"tail",parent:"body",pivot:[0,6,4],boxes:[[-1.5,-1.5,-.4,3,3,3,0,coat(5)],[-2.5,-2.5,2.2,5,5,3,0,coat(6)],[-2,-2,5,4,4,3,0,(e,o,n,r,s)=>h3(o,n,7+t[e])>.7?a:c],[-1,-1,7.8,2,2,2,0,tip]]},{name:"legA",parent:"body",pivot:[0,3,0],boxes:[[.8,-3,-3.6,1,3,1,.12,leg],[-1.8,-3,2.4,1,3,1,.12,leg]]},{name:"legB",parent:"body",pivot:[0,3,0],boxes:[[-1.8,-3,-3.6,1,3,1,.12,leg],[.8,-3,2.4,1,3,1,.12,leg]]}],h={head:{ry:0,rx:0,rz:0},tail:{rx:0,ry:0},legA:{t:[0,0,0]},legB:{t:[0,0,0]}};return{hat:n,fox:p,pose:function pose(t,e){const o=e/1e3,n=t?Math.max(0,Math.min(1,t.hopAmt||0)):0,a=Math.sin(t&&t.hop||0),r=1.5/16*n,s=Math.max(0,Math.sin(.41*o+1)),i=(1-n)*s*s*s*s*s*s*.4;return h.head.ry=.38*Math.sin(.6*o)*(1-n),h.head.rx=.05*Math.sin(1.9*o)+.1*n-.05*Math.abs(a)*n,h.head.rz=i,h.tail.rx=.42*n-.62+.07*Math.sin(2.3*o),h.tail.ry=Math.sin(o*(2.4+6*n))*(.34-.12*n),h.legA.t[1]=.045*Math.max(0,a)*n,h.legA.t[2]=-a*r,h.legB.t[1]=.045*Math.max(0,-a)*n,h.legB.t[2]=a*r,h}}})();c.frostxmas=W.hat,h.snowfox=W.fox;
{
  const eyeShine = (i, j, cols) => cols.includes(i) && j === 1 ? '#FFFFFF' : null;
  // 1) 猫猫虫（咖波）：圆滚滚的蓝色虫猫，六只小短腿 + 猫耳 + 白肚皮 + 大眼睛 + 粉红小嘴
  const cbBody = (f, i, j, fw, fh) => {
    if (f === 'front') {
      if (j >= 4 && i >= 2 && i <= 7) return j === 4 ? '#D8F4FF' : '#B4E4FF';
      if (j >= 5 && (i === 3 || i === 5)) return '#9BD8FA';
      if (j === fh - 1) return '#3A84CA';
      return (i + j) % 5 === 0 ? '#61C0F6' : '#4FAEEA';
    }
    if (f === 'top') return (i + j) % 4 === 0 ? '#73CCFA' : '#5CB9F2';
    if (f === 'bottom') return '#2B6FAE';
    if (f === 'back') return j >= 4 ? '#3D8FD4' : (i % 3 === 0 ? '#4398DA' : '#4EA9E6');
    return j === fh - 1 ? '#2E78B8' : (hash(i, j, 11) > 0.8 ? '#63BFF5' : '#4EA8E4');
  };
  const cbHead = (f, i, j, fw, fh) => {
    if (f === 'front') {
      if (j >= 1 && j <= 2 && (i === 1 || i === 2 || i === 7 || i === 8)) return (j === 2 && (i === 2 || i === 7)) ? '#16243A' : '#FFFFFF';
      if (j === 2 && (i === 2 || i === 7)) return '#16243A';
      if (j === 4 && (i === 1 || i === 8)) return '#FFB2CF';
      if (j === 4 && (i === 4 || i === 5)) return '#FF6B86';
      if (j === 5 && (i === 4 || i === 5)) return '#FF9CB0';
      if (j === fh - 1) return '#3B86CC';
      return (i + j) % 6 === 0 ? '#69C3F7' : '#55B4EF';
    }
    if (f === 'top') return (i + j) % 4 === 0 ? '#7AD0FA' : '#5DB9F2';
    if (f === 'bottom') return '#2C71B0';
    if (f === 'back') return '#4092D6';
    return j === fh - 1 ? '#347EC0' : '#4BA6E4';
  };
  const blueArm = (side) => (f, i, j, fw, fh) => j >= fh - 1 ? '#2E78B8' : (i === 0 ? '#3F8FD2' : '#5CB8F0');
  h.catbug = [{
    name: 'body', pivot: [0, 0, 0],
    boxes: [
      [-5, 2, -4, 10, 7, 8, 0, cbBody],
      [-4, 0, -3, 2, 2, 2, 0, blueArm()], [-1, 0, -3, 2, 2, 2, 0, blueArm()], [2, 0, -3, 2, 2, 2, 0, blueArm()],
      [-4, 0, 2, 2, 2, 2, 0, blueArm()], [-1, 0, 2, 2, 2, 2, 0, blueArm()], [2, 0, 2, 2, 2, 2, 0, blueArm()],
      [-1, 4, 4, 2, 2, 2, 0, blueArm()]
    ]
  }, {
    name: 'head', parent: 'body', pivot: [0, 8, 0],
    boxes: [
      [-5, 0, -4, 10, 6, 8, 0, cbHead],
      [-4, 5, -3, 2, 3, 2, 0, (f, i, j) => f === 'front' ? (i === 0 ? '#F8B4D0' : '#5CB9F2') : '#459DDE'],
      [2, 5, -3, 2, 3, 2, 0, (f, i, j) => f === 'front' ? (i === 1 ? '#F8B4D0' : '#5CB9F2') : '#459DDE'],
      [-1, 6, -1, 2, 1, 2, 0, () => '#6AC4F7']
    ]
  }, {
    name: 'rarm', parent: 'body', pivot: [5, 6, 0],
    boxes: [[0, -2, -1, 2, 4, 2, 0, blueArm()]]
  }, {
    name: 'larm', parent: 'body', pivot: [-5, 6, 0],
    boxes: [[-2, -2, -1, 2, 4, 2, 0, blueArm()]]
  }];

  // 2) 小橘猫：虎斑纹、白手套、白围兜、绿眼睛、翘尾巴
  const kitBody = (f, i, j, fw, fh) => {
    if (f === 'front') {
      if (j >= 3 && i >= 1 && i <= fw - 2) return '#FFF3DE';
      return (j <= 1 && i % 2 === 0) ? '#D8792A' : '#F3A64E';
    }
    if (f === 'top') return i % 2 === 0 ? '#D8792A' : '#E8943C';
    if (f === 'bottom') return '#F7D9AF';
    if (f === 'left' || f === 'right') return (j <= 1 && i % 2 === 0) ? '#D8792A' : '#F2A24A';
    return (j <= 2 && i % 2 === 0) ? '#D8792A' : '#F2A24A';
  };
  const kitHead = (f, i, j, fw, fh) => {
    if (f === 'front') {
      if (j === 2 && (i === 1 || i === 4)) return i === 1 ? '#2F6E38' : '#2F6E38';
      if (j === 2 && (i === 2 || i === 3)) return '#FFF3DE';
      if (j === 3 && (i === 2 || i === 3)) return '#FF9AA6';
      if (j >= 3 && i >= 1 && i <= 4) return '#FFF3DE';
      if (j === 0 && (i === 1 || i === 4)) return '#C96F24';
      return '#F4A950';
    }
    if (f === 'top') return (i === 1 || i === 4 || j === 2) ? '#D8792A' : '#F4A950';
    if (f === 'bottom') return '#F9DFC0';
    return j === 0 ? '#D8792A' : (i === 0 && j === 2 ? '#D8792A' : '#F2A24A');
  };
  h.kitten = [{
    name: 'body', pivot: [0, 0, 0],
    boxes: [
      [-3, 2, -4, 6, 5, 8, 0, kitBody],
      [-3, 0, 3, 2, 2, 2, 0, kitBody], [1, 0, 3, 2, 2, 2, 0, kitBody],
      [1, 4, 3, 2, 2, 2, 0, () => '#F2A24A'], [1, 6, 4, 2, 2, 2, 0, () => '#D8792A'], [1, 8, 3, 2, 2, 2, 0, () => '#FFF3DE']
    ]
  }, {
    name: 'head', parent: 'body', pivot: [0, 7, -2],
    boxes: [
      [-3, 0, -3, 6, 5, 5, 0, kitHead],
      [-3, 4, -2, 2, 2, 2, 0, (f, i, j) => f === 'front' ? (i === 1 ? '#FFB7C4' : '#F4A950') : '#F2A24A'],
      [1, 4, -2, 2, 2, 2, 0, (f, i, j) => f === 'front' ? (i === 0 ? '#FFB7C4' : '#F4A950') : '#F2A24A']
    ]
  }, {
    name: 'rarm', parent: 'body', pivot: [3, 5, -2],
    boxes: [[0, -4, -1, 2, 4, 2, 0, (f, i, j, fw, fh) => j >= fh - 1 ? '#FFF8EC' : '#F2A24A']]
  }, {
    name: 'larm', parent: 'body', pivot: [-3, 5, -2],
    boxes: [[-2, -4, -1, 2, 4, 2, 0, (f, i, j, fw, fh) => j >= fh - 1 ? '#FFF8EC' : '#F2A24A']]
  }];

  // 3) 雪团兔：长耳朵（粉色内耳）、红宝石眼、粉鼻子、白绒球尾巴
  const bunnyFur = (f, i, j, fw, fh) => {
    if (f === 'front' && j === fh - 1) return '#DDE6F3';
    if (f === 'top') return '#FFFFFF';
    return hash(i, j, 31) > 0.8 ? '#EAF1FA' : '#F8FAFF';
  };
  const bunnyHead = (f, i, j, fw, fh) => {
    if (f === 'front') {
      if (j === 2 && (i === 1 || i === 4)) return '#B72A54';
      if (j === 2 && (i === 1 || i === 4)) return '#B72A54';
      if (j === 2 && (i === 2 || i === 3)) return '#FFFFFF';
      if (j === 4 && (i === 2 || i === 3)) return '#FF9DB8';
      if (j === 3 && (i === 2 || i === 3)) return '#F3B7CA';
      if (j >= 4) return '#F0F4FB';
      return '#F8FAFF';
    }
    return f === 'bottom' ? '#DCE5F2' : '#F8FAFF';
  };
  const earOuter = (side) => (f, i, j, fw, fh) => f === 'front' ? (i === 0 || i === 1 ? '#FFC0D4' : '#F8FAFF') : (j === fh - 1 ? '#F2C6D6' : '#F8FAFF');
  h.bunny = [{
    name: 'body', pivot: [0, 0, 0],
    boxes: [
      [-3, 1, -3, 6, 5, 7, 0, bunnyFur],
      [-3, 0, -2, 2, 2, 4, 0, bunnyFur], [1, 0, -2, 2, 2, 4, 0, bunnyFur],
      [-1, 2, 4, 2, 2, 2, 0, () => '#FFFFFF'], [0, 1, 5, 2, 2, 1, 0, () => '#EEF3FA']
    ]
  }, {
    name: 'head', parent: 'body', pivot: [0, 6, 0],
    boxes: [
      [-3, 0, -3, 6, 6, 6, 0, bunnyHead],
      [-3, 5, -2, 2, 6, 2, 0, earOuter()], [1, 5, -2, 2, 6, 2, 0, earOuter()],
      [-3, 10, -2, 2, 2, 2, 0, () => '#F8FAFF'], [1, 10, -2, 2, 2, 2, 0, () => '#F8FAFF'],
      [-1, 6, -1, 2, 1, 2, 0, () => '#FFFFFF']
    ]
  }, {
    name: 'rarm', parent: 'body', pivot: [3, 4, -1],
    boxes: [[0, -2, -1, 2, 3, 2, 0, (f, i, j, fw, fh) => f === 'front' ? '#FFD4E0' : '#F8FAFF']]
  }, {
    name: 'larm', parent: 'body', pivot: [-3, 4, -1],
    boxes: [[-2, -2, -1, 2, 3, 2, 0, (f, i, j, fw, fh) => f === 'front' ? '#FFD4E0' : '#F8FAFF']]
  }];

  // 4) 小黄鸭：橘色大扁嘴、会扇的翅膀、橘脚蹼、翘尾羽
  const duckBody = (f, i, j, fw, fh) => {
    if (f === 'front') return j >= 2 ? '#FFE884' : '#FFD84A';
    if (f === 'top') return '#FFE98C';
    if (f === 'bottom') return '#F2BE30';
    if (f === 'back') return j >= 3 ? '#FFE884' : '#F9CB36';
    return j >= 3 ? '#FFE884' : '#FFD84A';
  };
  const duckHead = (f, i, j, fw, fh) => {
    if (f === 'front') {
      if (j === 3 && (i === 1 || i === 4)) return '#1B1B1B';
      if (j === 3 && (i === 2 || i === 3)) return '#FFE884';
      if (j === 1 && (i === 1 || i === 4)) return '#FFF4B8';
      return '#FFDA4E';
    }
    if (f === 'top') return '#FFE98C';
    return '#F9CF3A';
  };
  h.duck = [{
    name: 'body', pivot: [0, 0, 0],
    boxes: [
      [-3, 1, -4, 6, 4, 7, 0, duckBody],
      [-2, 0, -3, 2, 1, 3, 0, (f, i, j) => f === 'top' ? '#FFB23E' : '#F08A1E'],
      [0, 0, -3, 2, 1, 3, 0, (f, i, j) => f === 'top' ? '#FFB23E' : '#F08A1E'],
      [0, 3, 3, 2, 2, 3, 0, (f, i, j) => j >= 1 ? '#FFE884' : '#F6C23A'],
      [-2, 2, 3, 2, 1, 2, 0, () => '#F6C23A']
    ]
  }, {
    name: 'head', parent: 'body', pivot: [0, 5, 0],
    boxes: [
      [-3, 0, -3, 6, 6, 6, 0, duckHead],
      [-2, 1, -5, 4, 2, 2, 0, (f, i, j, fw, fh) => j === fh - 1 ? '#D97014' : '#F79524'],
      [-2, 0, -5, 4, 1, 2, 0, () => '#E07A18'],
      [-1, 6, -1, 2, 1, 2, 0, () => '#FFE27A']
    ]
  }, {
    name: 'rarm', parent: 'body', pivot: [3, 4, -1],
    boxes: [[0, -2, -2, 2, 4, 4, 0, (f, i, j) => j >= 2 ? '#FFE884' : '#F6C23A']]
  }, {
    name: 'larm', parent: 'body', pivot: [-3, 4, -1],
    boxes: [[-2, -2, -2, 2, 4, 4, 0, (f, i, j) => j >= 2 ? '#FFE884' : '#F6C23A']]
  }];

  // 5) 小狐狸：尖耳朵、白围脖、黑鼻头、大尾巴（白色尾尖）
  const foxBody = (f, i, j, fw, fh) => {
    if (f === 'front') {
      if (j >= 2 && i >= 1 && i <= fw - 2) return '#FFF4E6';
      return j >= 3 ? '#E87432' : '#F2842B';
    }
    if (f === 'top') return '#D9662A';
    if (f === 'bottom') return '#FFF1DE';
    return j >= 3 ? '#FFF1DE' : '#E87432';
  };
  const foxHead = (f, i, j, fw, fh) => {
    if (f === 'front') {
      if (j === 2 && (i === 1 || i === 4)) return '#2A1A12';
      if (j >= 3) return '#FFF4E6';
      if (j === 0) return '#D9662A';
      return '#F2842B';
    }
    if (f === 'top') return '#D9662A';
    if (f === 'bottom') return '#FFF4E6';
    return '#E87432';
  };
  const foxEar = (f, i, j, fw, fh) => f === 'front' ? (i === 0 ? '#FFD9C2' : '#F2842B') : (j >= fh - 1 ? '#3A2418' : '#E87432');
  const foxTail = (f, i, j, fw, fh) => j >= fh - 2 || i >= fw - 2 ? '#FFF6EA' : (f === 'top' ? '#E87432' : '#F2842B');
  h.fox = [{
    name: 'body', pivot: [0, 0, 0],
    boxes: [
      [-3, 1, -4, 6, 4, 7, 0, foxBody],
      [-3, 0, -3, 2, 2, 2, 0, () => '#3A2A22'], [1, 0, -3, 2, 2, 2, 0, () => '#3A2A22'],
      [-3, 0, 2, 2, 2, 2, 0, () => '#3A2A22'], [1, 0, 2, 2, 2, 2, 0, () => '#3A2A22'],
      [0, 1, 3, 4, 3, 4, 0, foxTail], [1, 3, 6, 3, 3, 4, 0, foxTail], [2, 5, 8, 2, 2, 2, 0, () => '#FFF6EA']
    ]
  }, {
    name: 'head', parent: 'body', pivot: [0, 5, -2],
    boxes: [
      [-3, 0, -3, 6, 5, 5, 0, foxHead],
      [-2, 0, -5, 4, 2, 3, 0, (f, i, j) => f === 'front' ? (j === 0 ? '#2A1A12' : (i === 0 || i === 3 ? '#E87432' : '#FFF4E6')) : '#E87432'],
      [-3, 4, -2, 2, 3, 2, 0, foxEar], [1, 4, -2, 2, 3, 2, 0, foxEar],
      [-2, 4, -3, 4, 1, 1, 0, () => '#FFF4E6']
    ]
  }, {
    name: 'rarm', parent: 'body', pivot: [3, 4, -1],
    boxes: [[0, -2, -1, 2, 3, 2, 0, (f, i, j, fw, fh) => j >= fh - 1 ? '#3A2A22' : '#F2842B']]
  }, {
    name: 'larm', parent: 'body', pivot: [-3, 4, -1],
    boxes: [[-2, -2, -1, 2, 3, 2, 0, (f, i, j, fw, fh) => j >= fh - 1 ? '#3A2A22' : '#F2842B']]
  }];

  // 6) 熊猫团子：黑眼圈、黑耳朵、黑手臂、白肚皮
  const pandaWhite = (f, i, j, fw, fh) => f === 'bottom' ? '#D9DDE6' : (hash(i, j, 41) > 0.85 ? '#F0F2F7' : '#FAFBFD');
  const pandaHead = (f, i, j, fw, fh) => {
    if (f === 'front') {
      if (((i === 1 || i === 2) || (i === 5 || i === 6)) && j >= 1 && j <= 3) {
        if (j === 2 && (i === 2 || i === 5)) return '#FFFFFF';
        return '#151515';
      }
      if (j === 4 && (i === 3 || i === 4)) return '#151515';
      if (j === 5 && (i === 3 || i === 4)) return '#D9A0A8';
      return '#FAFBFD';
    }
    if (f === 'top') return (i < 2 || i > fw - 3) ? '#1E1E1E' : '#FAFBFD';
    return f === 'bottom' ? '#DBDEE7' : '#F5F6FA';
  };
  const pandaBlack = (f, i, j) => j >= 4 && hash(i, j, 43) > 0.8 ? '#2C2C34' : '#1B1B20';
  h.panda = [{
    name: 'body', pivot: [0, 0, 0],
    boxes: [
      [-3, 1, -3, 6, 5, 6, 0, (f, i, j, fw, fh) => {
        if (f === 'front' && j >= 1 && i >= 1 && i <= 4) return '#FAFBFD';
        if ((f === 'left' || f === 'right') && j <= 1) return '#1B1B20';
        if (f === 'top') return (i < 2 || i > 3) ? '#1B1B20' : '#FAFBFD';
        return '#F2F4F8';
      }],
      [-3, 0, -2, 2, 2, 2, 0, pandaBlack], [1, 0, -2, 2, 2, 2, 0, pandaBlack],
      [-3, 0, 2, 2, 2, 2, 0, pandaBlack], [1, 0, 2, 2, 2, 2, 0, pandaBlack],
      [-1, 3, 3, 2, 2, 2, 0, () => '#FAFBFD']
    ]
  }, {
    name: 'head', parent: 'body', pivot: [0, 5, 0],
    boxes: [
      [-4, 0, -3, 8, 6, 6, 0, pandaHead],
      [-4, 5, -2, 2, 2, 2, 0, pandaBlack], [2, 5, -2, 2, 2, 2, 0, pandaBlack]
    ]
  }, {
    name: 'rarm', parent: 'body', pivot: [3, 5, 0],
    boxes: [[0, -3, -1, 2, 5, 2, 0, pandaBlack]]
  }, {
    name: 'larm', parent: 'body', pivot: [-3, 5, 0],
    boxes: [[-2, -3, -1, 2, 5, 2, 0, pandaBlack]]
  }];

  // 7) 小恐龙：绿色小霸王龙，奶油肚皮、背刺、长尾巴、小短手
  const dinoBody = (f, i, j, fw, fh) => {
    if (f === 'front') {
      if (j >= 1 && i >= 1 && i <= 4) return '#D6F2A8';
      return j >= 3 ? '#6FC96F' : '#58B85A';
    }
    if (f === 'top') return '#4CA64E';
    if (f === 'bottom') return '#C9EFA0';
    if (f === 'back') return j >= 2 ? '#C9EAA0' : '#4FA851';
    return j >= 3 ? '#C9EAA0' : '#58B85A';
  };
  const dinoHead = (f, i, j, fw, fh) => {
    if (f === 'front') {
      if (j === 3 && (i === 1 || i === 4)) return '#162416';
      if (j === 3 && (i === 2 || i === 3)) return '#BFEF8E';
      if (i === 1 || i === 4) return '#58B85A';
      return '#6FC96F';
    }
    if (f === 'top') return '#4CA64E';
    return f === 'bottom' ? '#C9EAA0' : '#58B85A';
  };
  h.dino = [{
    name: 'body', pivot: [0, 0, 0],
    boxes: [
      [-3, 1, -4, 6, 5, 7, 0, dinoBody],
      [-3, 0, -3, 2, 2, 3, 0, (f, i, j) => j === 1 && f === 'front' ? '#F6F6E8' : '#4FA851'],
      [1, 0, -3, 2, 2, 3, 0, (f, i, j) => j === 1 && f === 'front' ? '#F6F6E8' : '#4FA851'],
      [-1, 2, 3, 2, 3, 3, 0, () => '#58B85A'], [-1, 3, 6, 2, 3, 3, 0, () => '#58B85A'], [-1, 5, 8, 2, 2, 3, 0, () => '#6FC96F'],
      [-1, 6, -2, 2, 2, 2, 0, () => '#FFB347'], [-1, 6, 1, 2, 2, 2, 0, () => '#FFB347'], [-1, 7, 4, 2, 2, 2, 0, () => '#FFB347']
    ]
  }, {
    name: 'head', parent: 'body', pivot: [0, 6, -2],
    boxes: [
      [-3, 0, -3, 6, 5, 6, 0, dinoHead],
      [-2, 0, -5, 4, 2, 3, 0, (f, i, j) => f === 'front' ? (j === 0 ? '#F6F6E8' : '#8AD76E') : '#7CCB6A'],
      [-1, 4, -3, 2, 1, 2, 0, () => '#FFB347'],
      [-3, 1, -2, 1, 1, 1, 0, () => '#F6F6E8'], [2, 1, -2, 1, 1, 1, 0, () => '#F6F6E8']
    ]
  }, {
    name: 'rarm', parent: 'body', pivot: [3, 4, -2],
    boxes: [[0, -1, -1, 2, 2, 2, 0, () => '#6FC96F']]
  }, {
    name: 'larm', parent: 'body', pivot: [-3, 4, -2],
    boxes: [[-2, -1, -1, 2, 2, 2, 0, () => '#6FC96F']]
  }];

  // 8) 果冻史莱姆：半透明果冻质感、高光气泡、Q 弹大眼睛
  const jellyBody = (f, i, j, fw, fh) => {
    const h = hash(i, j, 51);
    if (f === 'top') return h > 0.7 ? '#E6FFFF' : '#A5EEFF';
    if (f === 'front') {
      if (j >= 3 && j <= 4 && (i === 2 || i === 3 || i === 6 || i === 7)) return (j === 3 && (i === 2 || i === 6)) ? '#F2FFFF' : '#16384A';
      if (j === 5 && (i === 4 || i === 5)) return '#2E8AB0';
      if (j === 5 && (i === 1 || i === 8)) return '#FF9BC8';
      if (h > 0.9) return '#D8FBFF';
    }
    if (f === 'bottom') return '#3A9EC4';
    return h > 0.88 ? '#BDF7FF' : (h > 0.5 ? '#7FE0F8' : '#6AD4F4');
  };
  const jellyCap = (f, i, j, fw, fh) => f === 'top' ? (hash(i, j, 53) > 0.65 ? '#F0FFFF' : '#C4F8FF') : (j === fh - 1 ? '#8FE8FF' : '#B3F4FF');
  h.jelly = [{
    name: 'body', pivot: [0, 0, 0],
    boxes: [
      [-5, 0, -5, 10, 6, 10, 0, jellyBody],
      [-4, 6, -4, 8, 1, 8, 0, jellyCap],
      [-3, 7, -3, 2, 1, 2, 0, () => '#E8FFFF'], [1, 7, 2, 2, 1, 2, 0, () => '#E8FFFF'],
      [-4, 2, -6, 2, 2, 1, 0, () => '#7FE0F8'], [2, 3, -6, 2, 2, 1, 0, () => '#7FE0F8']
    ]
  }, {
    name: 'rarm', parent: 'body', pivot: [5, 3, 0],
    boxes: [[0, -1, -1, 1, 2, 2, 0, () => '#7FE0F8']]
  }, {
    name: 'larm', parent: 'body', pivot: [-5, 3, 0],
    boxes: [[-1, -1, -1, 1, 2, 2, 0, () => '#7FE0F8']]
  }];

  // 9) 小水母：粉紫渐变伞盖、花边裙、六条摆动触手、腮红
  const jfDome = (f, i, j, fw, fh) => {
    const h = hash(i, j, 61);
    if (f === 'front') {
      if (j === 2 && (i === 2 || i === 3 || i === 6 || i === 7)) return (j === 2 && (i === 2 || i === 6)) ? '#FFFFFF' : '#2A2350';
      if (j === 4 && (i === 1 || i === 8)) return '#FFB7DA';
      if (j === 4 && (i === 4 || i === 5)) return '#B552C8';
      if (j === 0) return '#FFD4F4';
      return h > 0.8 ? '#F7C2F2' : '#E2A2F0';
    }
    if (f === 'top') return h > 0.75 ? '#FFE6FA' : '#EFC0F8';
    if (f === 'bottom') return '#C488DC';
    return h > 0.82 ? '#F6CBF7' : (h > 0.4 ? '#D894EE' : '#C985E6');
  };
  const jfTent = (f, i, j, fw, fh) => j >= fh - 1 ? '#8FE8FF' : (j % 2 ? '#E8A8F4' : '#F5C6FA');
  h.jellyfish = [{
    name: 'body', pivot: [0, 0, 0],
    boxes: [
      [-4, 0, -3, 1, 3, 1, 0, jfTent], [-2, 0, -4, 1, 4, 1, 0, jfTent], [0, 0, -3, 1, 3, 1, 0, jfTent],
      [1, 0, -4, 1, 4, 1, 0, jfTent], [3, 0, -3, 1, 3, 1, 0, jfTent],
      [-3, 0, 1, 1, 2, 1, 0, jfTent], [0, 0, 2, 1, 5, 1, 0, jfTent], [2, 0, 1, 1, 3, 1, 0, jfTent],
      [-5, 2, -5, 10, 1, 10, 0, (f, i, j) => (i + j) % 2 ? '#F8C8FA' : '#E6A2F2']
    ]
  }, {
    name: 'head', parent: 'body', pivot: [0, 3, 0],
    boxes: [
      [-5, 0, -5, 10, 6, 10, 0, jfDome],
      [-4, 6, -4, 8, 1, 8, 0, (f, i, j) => hash(i, j, 63) > 0.6 ? '#FFE8FC' : '#F3C4FA'],
      [-6, 2, -1, 1, 2, 2, 0, () => '#EEB4F6'], [5, 2, -1, 1, 2, 2, 0, () => '#EEB4F6']
    ]
  }];

  // 10) 星星精灵：五角星立体造型、发光金色渐变、腮红和小小的手臂
  const starPaint = (f, i, j, fw, fh) => {
    if (f === 'front' && j === 2 && (i === 1 || i === 4)) return '#4A3200';
    if (f === 'front' && j === 3 && (i === 0 || i === 5)) return '#FF9DB8';
    if (f === 'front' && j === 4 && (i === 2 || i === 3)) return '#C97B00';
    if (f === 'top' || f === 'front') return hash(i, j, 71) > 0.8 ? '#FFF6B8' : '#FFE45A';
    return '#F6C934';
  };
  h.star = [{
    name: 'body', pivot: [0, 0, 0],
    boxes: [
      [-3, 3, -2, 6, 6, 4, 0, starPaint],
      [-1, 9, -1, 2, 4, 2, 0, () => '#FFE45A'],
      [-6, 3, -1, 3, 4, 2, 0, () => '#FFD84A'], [3, 3, -1, 3, 4, 2, 0, () => '#FFD84A'],
      [-4, 0, -1, 3, 3, 2, 0, () => '#FFD24A'], [1, 0, -1, 3, 3, 2, 0, () => '#FFD24A'],
      [-5, 8, -1, 1, 1, 1, 0, () => '#FFF6C4'], [5, 5, 0, 1, 1, 1, 0, () => '#FFF6C4']
    ]
  }, {
    name: 'rarm', parent: 'body', pivot: [6, 5, 0],
    boxes: [[0, -1, -1, 2, 2, 2, 0, () => '#FFE45A']]
  }, {
    name: 'larm', parent: 'body', pivot: [-6, 5, 0],
    boxes: [[-2, -1, -1, 2, 2, 2, 0, () => '#FFE45A']]
  }];

  // 11) 大肥鱼（DeepSeek）：圆滚滚的蓝色鲸鱼，白肚皮、大眼睛、腮红、背鳍、侧鳍和尾鳍
  const bfBody = (f, i, j, fw, fh) => {
    if (f === 'front') {
      if ((i === 1 || i === 2 || i === 9 || i === 10) && (j === 1 || j === 2)) {
        if ((i === 1 || i === 9) && j === 1) return '#FFFFFF';
        return '#15243E';
      }
      if (j === 3 && (i === 1 || i === 10)) return '#FF9FC2';
      if (j === 4 && (i === 5 || i === 6)) return '#1E4B8F';
      if (j >= 4 && i >= 2 && i <= 9) return '#D6F3FF';
      if (j === 0) return '#2E72C8';
      return (i + j) % 5 === 0 ? '#63B8FF' : '#4798EE';
    }
    if (f === 'top') return (i + j) % 4 === 0 ? '#7CC6FF' : '#5AAEF7';
    if (f === 'bottom') return '#2C6BBE';
    if (f === 'back') return i % 3 === 0 ? '#3A84D8' : '#4798EE';
    return j === fh - 1 ? '#2E72C8' : (hash(i, j, 31) > 0.8 ? '#63B8FF' : '#4593E8');
  };
  const bfFin = (f, i, j, fw, fh) => j === fh - 1 ? '#2E72C8' : (f === 'front' || f === 'back' ? '#63B8FF' : '#3A84D8');
  h.deepseek = [{
    name: 'body', pivot: [0, 0, 0],
    boxes: [[-6, 0, -6, 12, 8, 12, 0, bfBody], [-3, 8, -2, 6, 2, 4, 0, bfFin]]
  }, {
    name: 'tail', parent: 'body', pivot: [0, 4, 6],
    boxes: [[-1.5, -1.5, 0, 3, 3, 4, 0, bfFin], [-4, -4, 3, 8, 7, 2, 0, bfFin]]
  }, {
    name: 'rarm', parent: 'body', pivot: [6, 3, 0],
    boxes: [[0, -1, -2, 3, 2, 4, 0, bfFin]]
  }, {
    name: 'larm', parent: 'body', pivot: [-6, 3, 0],
    boxes: [[-3, -1, -2, 3, 2, 4, 0, bfFin]]
  }];
}
const m={lantern:!0,jellyfish:!0,star:!0,deepseek:!0},u={lantern:!0,star:!0},b={cloudwhale:F.WAIST},M={cloudwhale:F.SIZE},D=.85,A={cloudwhale:F.alts},model=(t,e,o)=>function buildModel(t,e,o,n){if(t.models[e])return e;const a=[];let r=0,s=0,i=0;for(const t of o)for(const e of t.boxes){const t=e[3],o=e[4],n=e[5];r+2*(t+n)>64&&(r=0,s+=i,i=0),a.push([e,r,s]),r+=2*(t+n),i=Math.max(i,n+o)}const l=Math.max(16,1<<Math.ceil(Math.log2(s+i))),tex=()=>{const e=document.createElement("canvas");e.width=64,e.height=l;const o=e.getContext("2d"),n=o.createImageData(64,l),r=n.data,put=(t,e,o)=>{if(!o)return;const n=4*(64*e+t),a=parseInt(o.slice(1),16);r[n]=a>>16,r[n+1]=a>>8&255,r[n+2]=255&a,r[n+3]=255},face=(t,e,o,n,a,r)=>{for(let s=0;s<r;s++)for(let i=0;i<a;i++)put(o+i,n+s,t[7](e,i,s,a,r))};for(const[t,e,o]of a){const n=t[3],a=t[4],r=t[5];face(t,"top",e+r,o,n,r),face(t,"bottom",e+r+n,o,n,r),face(t,"right",e,o+r,r,a),face(t,"front",e+r,o+r,n,a),face(t,"left",e+r+n,o+r,r,a),face(t,"back",e+2*r+n,o+r,n,a)}return o.putImageData(n,0,0),t.tex2D(e,!1)},c=new Map(a.map(([t,e,o])=>[t,[e,o]])),p={parts:o.map(t=>({name:t.name,pivot:t.pivot,parent:t.parent,post:t.post,boxes:t.boxes.map(t=>[...c.get(t),t[0],t[1],t[2],t[3],t[4],t[5],t[6]||0])}))};for(const e of p.parts)e.mesh=t.makeModelPart(e.boxes,64,l,e.post);if(t.models[e]=p,t.entityTex[e]=tex(),n)for(const o of n.names){n.set(o);try{t.entityTex[e+":"+o]=tex()}finally{n.set(null)}}return e}(t,"cos_"+e+"_"+o,("hat"===e?c:h)[o],"pet"===e&&hasKey(A,o)?A[o]:null),petModel=(t,e,o,n,a,r,s)=>t.drawModel(e,n&&n._tex?e+":"+n._tex:e,o,n,a,r,s),C={potato:{ch:""}};let w=null;const L={"":function cat(){if(w)return w;const t=document.createElement("canvas");t.width=t.height=16;const s=t.getContext("2d");const M=["................","..OO........OO..",".OPPO......OPPO.",".OOOO......OOOO.",".OOOOOOOOOOOOOO.",".OOOOOOOOOOOOOO.",".OODDOOOOOODDOO.",".OOKKOOOOOOKKOO.",".OODDOOOOOODDOO.",".OOOOOOOOOOOOOO.",".OOOOWWWWWWOOOO.",".OOOOWWKKWWOOOO.",".OOOOWWPPWWOOOO.",".OODOOWWWWOODOO.","..OOOOOOOOOOOO..","...OOOOOOOOOO..."],C={O:"#F0A143",D:"#C9752A",P:"#F4A6B8",W:"#FFF6E4",K:"#2A1A12"};for(let r=0;r<16;r++)for(let c=0;c<16;c++){const h=M[r][c];if(C[h]){s.fillStyle=C[h];s.fillRect(c,r,1,1)}}return w=t}};C.cat={ch:"\ue10b"};L["\ue10b"]=function catEgg(){const t=document.createElement("canvas");t.width=t.height=16;const x=t.getContext("2d");const M=["................",".....OOOOOO.....","...OOOODDOOO....","..OOODDDDOOOO...","..OODODOOODDO...",".OOODDOOODOOOO..",".OOOOOOOWKOOO...",".OODDOOWKWKOO...",".OODDOOOWKOOOO..",".OOOOOOOOOOODD..",".OOOODDOOODDDO..","..OOODDOODDDDO..","..OOOOOOOOOOO...","...OOOOOOOOO....",".....OOOOOO.....","................"];const C={O:"#E9A23B",D:"#6B4423",W:"#FFFFFF",K:"#2A2018"};for(let r=0;r<16;r++)for(let c=0;c<16;c++){const ch=M[r][c];if(C[ch]){x.fillStyle=C[ch];x.fillRect(c,r,1,1)}}return t};function prefixed(t,e,o,n){const a=String(o),r=n||lookOf(t,e),s=r&&hasKey(C,r.pre)&&C[r.pre];return s&&!a.startsWith(s.ch)?s.ch+a:a}(()=>{const t=Font.render,e=new Map,o=Object.keys(L),n=new RegExp("(["+o.join("")+"])");Font.render=function(a,r,s=2,i=!1){const l=String(a);if(!o.some(t=>l.includes(t)))return t.call(this,l,r,s,i);const c=r+"\0"+s+(i?"s":"")+(this.noEmo?"n":"")+"\0"+l;let p=e.get(c);if(p)return p;const h=this.PAD;p=document.createElement("canvas"),p.width=Math.max(1,Math.ceil((this.width(l)+2*h)*s)),p.height=Math.ceil((this.H+2*h)*s);const f=p.getContext("2d");let d=0,F=!0;for(const e of l.split(n))if(e)if(L[e]){const t=L[e]();t?this.noEmo||(f.imageSmoothingEnabled=!1,f.drawImage(t,0,0,16,16,(h+d+.5)*s,(h-.2)*s,8.5*s,8.5*s)):F=!1,d+=this.charW(e)}else f.drawImage(t.call(this,e,r,s,i),d*s,0),d+=this.width(e);return F&&(e.set(c,p),e.size>200&&e.delete(e.keys().next().value)),p}})();const solidAt=(t,e,o,n)=>{const a=BLOCKS[t.getBlock(Math.floor(e),Math.floor(o),Math.floor(n))];return!(!a||!a.solid)};function floorAt(t,e,o,n){for(let a=Math.floor(o+1);a>=Math.floor(o)-3;a--)if(!solidAt(t,e,a,n)&&solidAt(t,e,a-1,n))return a;return null}const glowLight=(t,e)=>[t?t[0]:1,.88+.08*Math.sin(e/130)*Math.sin(e/370)+.04*Math.sin(e/53)];function petPose(t,e,o){const n=e/1e3,a=t&&t.wave>0?.5*Math.sin(12*t.wave)+.9:0;if("lantern"===o){const e=.07*Math.sin(1.7*n);return{body:{rx:t?Math.min(.4,.09*(t.speed||0)):0,rz:e},handle:{rz:.8*-e}}}return"cloudwhale"===o?F.pose(t,e):"chest"===o?E.pose(t,e):"snowfox"===o?W.pose(t,e):"deepseek"===o?{body:{ry:.08*Math.sin(.8*n),rz:.04*Math.sin(1.4*n)},tail:{ry:.35+.28*Math.sin(3.2*n)},rarm:{rz:.35+.28*Math.sin(3*n)},larm:{rz:-.35-.28*Math.sin(3*n+.5)}}:{head:{ry:.25*Math.sin(.7*n),rz:.06*Math.sin(1.3*n)},rarm:{rz:.35+a+.05*Math.sin(2*n)},larm:{rz:-.35-.05*Math.sin(2*n+1)}}}const y=[[.8,.65,0],[.35,.62,0],[0,.7,0],[.8,-.65,0],[.35,-.62,0],[0,-.7,0],[0,0,1.2]];function drawPet(t,e,o,n,a,r){const s=t.renderer,i=t.world,l=e.ipos(o),c=e===t.player,p=e.cosPet||(e.cosPet={pos:null,t:a,yaw:0,hop:0,hopAmt:0,idle:0,wave:0,side:Math.random()<.5?-1:1}),h=a-p.t,f=Math.min(.1,Math.max(0,h/1e3));p.t=a;const d=c&&t.playerBodyYaw?t.playerBodyYaw(o):e.bodyYaw??e.yaw??0,F=[-Math.sin(d),-Math.cos(d)],E=[Math.cos(d),-Math.sin(d)],W=floorAt(i,l[0],l[1],l[2]),A=b[r],C=!!m[r]||!!A||!!(e.flying||e.gliding||e.swimming||e.netSwim||c&&e.inWater)||null===W;let w,L,R;if(A){if(!p.pos||p.world!==i||h>500||Math.hypot(l[0]-p.pos[0],l[1]+A-p.pos[1],l[2]-p.pos[2])>10.5)p.pos=null,p.by=p.yaw=d,p.bank=0,p.over=!1;else if(void 0===p.by)p.by=d;else{const t=d-p.by;p.by+=Math.atan2(Math.sin(t),Math.cos(t))*(1-Math.exp(3*-f))}const t=-Math.sin(p.by),e=-Math.cos(p.by),o=Math.cos(p.by),n=-Math.sin(p.by);for(let a=0;a<y.length;a++){const r=y[a],s=r[1]*p.side;if(w=l[0]-t*r[0]+o*s,R=l[2]-e*r[0]+n*s,L=l[1]+A+r[2],!solidAt(i,w,L+.15,R)&&!solidAt(i,w+.3*(w-l[0]),L+.15,R+.3*(R-l[2])))break}}else if(C){const o=c&&0===t.perspective?.6:.15,n=e.gliding||e.swimming||e.netSwim;w=l[0]-.8*E[0]-F[0]*o,R=l[2]-.8*E[1]-F[1]*o,L=l[1]+(n?.3:1.3)}else{let t=null;for(const[e,o]of[[.9,.6*p.side],[.9,0],[0,0]])if(w=l[0]-F[0]*e+E[0]*o,R=l[2]-F[1]*e+E[1]*o,t=floorAt(i,w,l[1],R),null!==t)break;L=null===t||Math.abs(t-l[1])<.6?l[1]:t}(!p.pos||p.world!==i||Math.hypot(w-p.pos[0],L-p.pos[1],R-p.pos[2])>12)&&(p.pos=[w,L,R],p.world=i,p.by=d);const g=p.pos,B=g[0],x=g[2],G=Math.hypot(w-B,R-x);C||G>.5?p.going=!0:G<.08&&(p.going=!1);let k=w,v=R;if(A){const t=B-l[0],e=x-l[2],o=w-B,n=R-x,a=o*o+n*n,r=Math.abs(L-l[1]-A)<.1,s=a>1e-6?-(t*o+e*n)/a:0,c=r&&s>0&&s<1&&Math.hypot(t+o*s,e+n*s)<.4;(!r||p.over&&!c&&Math.hypot(t,e)>=.6)&&(p.over=!1),c?p.over&&p.overT>=.8&&g[1]-l[1]-A<1.05&&(p.over=!1,p.overNo=!0):p.overNo=!1,c&&!p.over&&(solidAt(i,l[0]-.8*F[0],L+.15,l[2]-.8*F[1])?p.overNo||solidAt(i,l[0],l[1]+A+1.3+.3,l[2])?solidAt(i,l[0]+.8*F[0],L+.15,l[2]+.8*F[1])||(k=l[0]+.8*F[0],v=l[2]+.8*F[1]):p.over=!0:(k=l[0]-.8*F[0],v=l[2]-.8*F[1])),p.over?(void 0!==p.oy&&(g[1]+=l[1]-p.oy),L=l[1]+A+1.3,p.overT=(p.overT||0)+f):p.overT=0,p.oy=l[1]}if(p.going&&!(p.over&&g[1]-l[1]-A<1.05)){const t=1-Math.exp(-f*(A?p.over?6:8+10*Math.max(0,G-.4):C?4:5));g[0]+=(k-g[0])*t,g[2]+=(v-g[2])*t}if(g[1]+=(L-g[1])*(1-Math.exp(-f*(A?8:C?4:12))),A&&Math.abs(g[1]-l[1]-A)<1.05){const t=g[0]-l[0],e=g[2]-l[2],o=Math.hypot(t,e);if(o<.55){const n=o>.001?.55/o:0;g[0]=l[0]+(n?t*n:.55*E[0]*p.side),g[2]=l[2]+(n?e*n:.55*E[1]*p.side)}}const K=f>0?Math.hypot(g[0]-B,g[2]-x)/f:0,T=K>.3;p.speed=(p.speed||0)+(K-(p.speed||0))*(1-Math.exp(6*-f));let S=(T?Math.atan2(-(g[0]-B),-(g[2]-x)):A?d:Math.atan2(-(l[0]-g[0]),-(l[2]-g[2])))-p.yaw;if(S=Math.atan2(Math.sin(S),Math.cos(S)),S*=1-Math.exp(8*-f),p.yaw+=S,A){const t=Math.max(-.26,Math.min(.26,f>0?S/f*.05:0));p.bank=(p.bank||0)+(t-(p.bank||0))*(1-Math.exp(5*-f))}p.hopAmt+=((T&&!C?1:0)-p.hopAmt)*(1-Math.exp(8*-f)),p.hopAmt>.01&&(p.hop+=8*f),p.idle=T?0:p.idle+f,p.wave>0?p.wave-=f:!C&&p.idle>3&&Math.random()<.15*f&&(p.wave=1.2);const P=a/1e3,_=.2*Math.abs(Math.sin(p.hop))*p.hopAmt,I=g[1]+_+(A?.05*Math.sin(1.8*P):C?.06*Math.sin(2.5*P):0);if(c&&0===t.perspective&&Math.hypot(g[0]-s.camPos[0],I+.3-s.camPos[1],g[2]-s.camPos[2])<.6)return;const U=A?.6:.4;if(!aabbInFrustum(s.planes,g[0]-U,I-(A?.15:0),g[2]-U,g[0]+U,I+.7,g[2]+U))return;const O=C?1:1+.025*Math.sin(3*P)*(1-p.hopAmt)-.05*Math.cos(2*p.hop)*p.hopAmt,H=M4.create();M4.translate(H,g[0],I,g[2]),M4.rotY(H,p.yaw);const N=M[r]||D;M4.scale(H,N/Math.sqrt(O),N*O,N/Math.sqrt(O));const Y=i.getLight(Math.floor(g[0]),Math.floor(I+.3),Math.floor(g[2]));let J=Y?[(Y>>4)/15,(15&Y)/15]:e.lightAt();u[r]&&(J=glowLight(J,a)),p.glow=u[r]?[g[0],I+.3,g[2]]:null,p.glowT=a;const z=model(s,"pet",r);if(petModel(s,z,H,petPose(p,a,r),J,n,{}),A){const t=floorAt(i,g[0],I,g[2]);if(null!==t){const e=Math.abs(t-l[1])<.6?l[1]:t,o=I-e;o>0&&o<3&&s.drawShadow(g[0],e,g[2],.17,.3*(1-o/3))}}else!C&&_<.5&&s.drawShadow(g[0],g[1],g[2],.28,.45*(1-2*_))}const hidden=t=>!!(t.invisible||t.hasEffect&&t.hasEffect("invisibility"));function drawPets(t,e,o){const n=t.player,a=performance.now(),r=[];if(n&&!n.dead&&!(n.deathTime>0)&&"spectator"!==t.mode&&!hidden(n)&&shown(t,n)){const e=worn(t,n,"pet");e&&r.push([n,e])}if(n&&(t=>"all"===mode(t)&&!(void 0===t.settings.cosShow&&"fast"===t.settings.graphics))(t)){const e=[];for(const o of t.entities){if("player"!==o.type||o===n||o.dead||o.deathTime>0||hidden(o))continue;const a=worn(t,o,"pet");if(!a)continue;const r=Math.hypot(o.pos[0]-n.pos[0],o.pos[1]-n.pos[1],o.pos[2]-n.pos[2]);r<=32&&e.push([r,o,a])}e.sort((t,e)=>t[0]-e[0]);for(const[,t,o]of e.slice(0,20))r.push([t,o])}if(!r.length)return;const s=t.renderer.gl;s.enable(s.DEPTH_TEST),s.disable(s.CULL_FACE);for(const[n,s]of r)try{drawPet(t,n,e,o,a,s)}catch(e){t.reportError("pet",e,!0)}s.enable(s.CULL_FACE)}(()=>{const t=Game.prototype.drawEntityList;Game.prototype.drawEntityList=function(e,o,n,a){if(t.call(this,e,o,n,a),"play"===this.state&&this.world&&this.player)try{drawPets(this,o,n)}catch(t){this.reportError("pets",t,!0)}}})();const R={straw:{pal:{L:o,D:n,R:"#8A1E1E",r:"#701515",b:"#A8873F"},rows:["................","................","................","................",".....LDLDLD.....","....LDLDLDLD....","....DLDLDLDL....","....LDLDLDLD....","....RrRRrRRr....","....DLDLDLDL....",".LDLDLDLDLDLDLD.","LDLDLDLDLDLDLDLD",".bbbbbbbbbbbbbb.","................","................","................"]},tophat:{pal:{K:r,k:"#4A4A58",g:"#5A5A68",R:"#9A1A2C",r:"#7A1020",s:"#0E0E12"},rows:["................",".....gggggg.....",".....KkKKKK.....",".....KkKKKK.....",".....KkKKKK.....",".....KkKKKK.....",".....KkKKKK.....",".....KkKKKK.....",".....RRRRRR.....",".....rrrrrr.....","..gggggggggggg..",".KKKKKKKKKKKKKK.","..ssssssssssss..","................","................","................"]},crown:{pal:{y:"#FFF2A0",G:s,L:i,d:l,R:"#E0303A",B:"#3A6AE0",E:"#2FC46A"},rows:["................","................","................","..y....yy....y..","..G...GGGG...G..","..GG..GRRG..GG..","..GGGGGGGGGGGG..","..LLLLLLLLLLLL..","..GBGGGRRGGGEG..","..GBGGGRRGGGEG..","..GGGGGGGGGGGG..","..dddddddddddd..","................","................","................","................"]},snowman:{pal:{W:"#F4F8FF",S:"#C5D0DE",k:p,o:"#F08A24",R:"#D23A3A",t:"#6B4A2B"},rows:["................","......WWWW......",".....WWWWWW.....",".....WkWWkW.....",".....WWWWooo....",".....WkWkWW.....","......WkWW......","....RRRRRRRR....","..t.WWWWWRWW.t..","...tWWWkWRWWt...","....WWWWWRWW....","....WWWkWWWW....","....WWWWWWWW....",".....SSSSSS.....","................","................"]},chef:{pal:{W:"#FFFFFF",s:"#D8D8E2",p:"#E6E6EE",d:"#B8B8C4",g:"#5DAA3C",G:"#3E8A2A"},rows:["................",".....WW..WW.....","...WWWWWWWWWW...","..WWWWWWWWWWWW..","..WWWWWWWWWWWW..","..WsWWWWWWWWsW..","...ssWWWWWWss...","....ssssssss....","....WgWWWWWW....","....WGgWpWpW....","....WWpWpWpW....","....pWpWpWpW....","....dddddddd....","................","................","................"]},cloudwhale:{pal:{D:"#3F6FE0",C:"#4C7DE8",G:"#5E90F0",H:"#86B0F5",J:"#D6E7FD",K:"#C2DAFA",F:"#18203F",E:"#FFFFFF",I:"#F5A3BC",A:"#3560CC",B:"#4472E0",L:"#EAF2FD",M:"#CFDFF6",s:"#A8F0FF",y:"#FFF3B4",w:"#9FE4FF",m:"#2A458F"},rows:["................................","................................","................................","................................",".......................AA....AA.","........w...w..........AAB..BAA.",".......w..E..w..........BBBBBB..",".........wEw.............BBBB...","..........w..............CBB....","..........E.............CCBB....","........DDDDDDDD.......CCCB.....","......DDDsDDDDDyDDD...CCCC......",".....CDDDDDDsDDDDDDDCCCCC.......","....CCCDDDyDDDDDsDCCCCCC........","...CCEFCCCCCCCCCCCCCCCC.........","...CCFFCCCCCCCCCCCCCCCG.........","...CCFFGCGGCGGCGGGCGGG..........","...GGGGIIGGGGGGGGGGGG...........","...mmmHHHHBBHHHHHHHH............","....JJJJJJBBBBJJJJJ.............",".....JJJJJJJAAAKKK..............",".....EEKKKKKKKKEEE..............","...EEEEEEEEEEEEEEEEEE...........","..EEEEEEEEEEEEEEEEEEEE..........","..LEEEEEEELLEEEEEEEELL..........","...LLLLLLLLLLLLLLLLLL...........","....MMMMLLLLLLLLMMMM............",".........MMMMMM.................","................................","................................","................................","................................"],small:["................","................","....w.......A.A.","...wEw......BBB.","....E.......BB..","...DDDDD...CB...","..DDsDDyDD.CC...",".CDDDDDDsDCCC...",".CFCCCCCCCCC....",".CFCGGGGGGCG....",".GGIHHBBHHH.....","..JJJJJAKK......",".EEEEEEEEEE.....","EEEEEEEEEEEE....",".LLMMLLLLMM.....","................"]},chest:{pal:{W:"#AC7038",w:"#84522A",G:"#F2C94C",L:"#FFE27A",d:"#C8961E",k:"#24140A",c:"#FFD23A",s:"#FFF0A8",R:"#7A1E30"},rows:[".......cc.......","......cscc......",".......cc.......","................","...dGGGGGGGGd...","..dWWGwWWwGWWd..","..GWwGWWWWGwWG..","..LLLLLLLLLLLL..","..RcscccsccscR..","..LLLLLGGLLLLL..","..GWkWWGkGWkWG..","..GwkWwGdGwkwG..","..GWWwWWWWWwWG..","..dddddddddddd..","..dd........dd..","................"]},frostxmas:{pal:{W:"#FFFFFF",w:"#DCDCE4",R:"#D42A2A",r:"#B01E22",L:"#E84A4A"},rows:["................","................",".......LR.......","......LRRr......",".....LRRRRr.WW..",".....LRRRRrrWWw.","....LRRRRRRrrWw.","....LRRRRRRRr...","...LRRRRRRRRRr..","...LRRRRRRRRRr..","..WWWWWWWWWWWWW.","..WWWWWWWWWWWWw.","..wWWWWWWWWWWww.","...wwwwwwwwwww..","................","................"]},snowfox:{pal:{W:"#F7FBFF",w:"#E3EEF9",s:"#CCDDEE",B:"#8CC8F5",b:"#5BA6E8",L:"#BFE0FA",e:"#2A78D2",n:"#2B3B57",c:"#9AF4FF"},rows:["................","..b...b.........","..BW.WB.........","..WWWWW.....LB..",".WWWBWWW...LBBb.",".WeWWWeW...WLBb.",".WWWWWWW..WWWL..","..wWnWw..WWWW...","...WWWWWWWWWW...","..WWWWLWWWWW....","..WWcWLLLWWW....","..wWWWWLWWWw....","..wWWwwwwWWw....","..WW......WW....","..BB......BB....","................"]},lantern:{pal:{k:"#55555F",K:"#33333B",y:"#FFC24A",Y:"#FFE08A",W:"#FFF6D0",e:"#5A3A10",m:"#B0601A",b:"#FFB08A"},rows:["................","......kkkk......","......k..k......","....KKKKKKKK....",".....KKKKKK.....","....kyyyyyyk....","....kYYYYYYk....","....kYeYYeYk....","....kbYWWYbk....","....kYYmmYYk....","....kyYWWYyk....","....kyyyyyyk....","....KKKKKKKK....",".....KKKKKK.....","................","................"]},deepseek:{pal:{B:"#4798EE",L:"#63B8FF",W:"#FFFFFF",K:"#15243E",P:"#FF9FC2",D:"#2E72C8"},rows:["................","......DDDD......",".....DDDDDD.....","...BBBBBBBBBB...","..BLLBBBBBBLLB..",".BBWKBBBBBBKWBB.",".BBWKBBBBBBKWBB.","BBBBBBBBBBBBBBBB","BBPPBBBBBBBBPPBB","BBBBBWWWWWWBBBBB","BBBBWWWWWWWWBBBB","BBLDWWWWWWWWDLBB",".BBDDDDDDDDDDBB.","..BBBDDDDDDBBB..","....BBDDDDBB....","................"]}},grey=t=>{const e=parseInt(t.slice(1),16),o=Math.round(.5*(.3*(e>>16&255)+.59*(e>>8&255)+.11*(255&e))+20);return"rgb("+o+","+o+","+o+")"};const g={fb:null,w:0,h:0,px:null};function reachOf(t){const e={},o=[1e9,1e9,1e9],n=[-1e9,-1e9,-1e9];for(const a of t.parts){const t=a.parent&&e[a.parent]?e[a.parent]:[0,0,0],r=[t[0]+a.pivot[0],t[1]+a.pivot[1],t[2]+a.pivot[2]];e[a.name]=r;for(const t of a.boxes)for(let e=0;e<3;e++)o[e]=Math.min(o[e],r[e]+t[2+e]),n[e]=Math.max(n[e],r[e]+t[2+e]+t[5+e])}return o[0]>n[0]?null:[o.map(t=>t/16),n.map(t=>t/16)]}Object.assign(R,{catbug:{"pal":{"O": "#5CB9F2", "B": "#2E78B8", "W": "#FFF4DC", "K": "#16243A", "P": "#FFB2CF"},"rows":["................", "..BB........BB..", ".BOOB......BOOB.", ".OOOO......OOOO.", "..OOOOOOOOOOOO..", ".OOKKOOOOOOKKOO.", ".OOKKOOOOOOKKOO.", "..OOOOWWWWOOOO..", "..OOOOWWWWOOOO..", "..OOPOWWWWOPOO..", "...OOOOOOOOOO...", "..BOOOOOOOOOOB..", "..BOOOOOOOOOOB..", "...OO......OO...", "...OO......OO...", "................"]},kitten:{"pal":{"O": "#F3A64E", "D": "#D8792A", "W": "#FFF3DE", "G": "#2F6E38", "P": "#FF9AA6", "K": "#C96F24"},"rows":["................", "..K.........K...", "..OO.......OO...", ".ODDO.....ODDO..", ".OOOOOOOOOOOOOO.", ".OOGGOOOOOGGOOO.", ".OOGGOOOOOGGOOO.", ".OOOOWWWWWOOOO..", ".OOOWWWWWWWOOOO.", "..OOWWWPPWWWOO..", "...OOOWWWWOOOO..", "...DOOOOOOOOD...", "...DOWWWWWWOD...", "....OOOOOOOO....", "....DDD..DDD....", "................"]},bunny:{"pal":{"W": "#F8FAFF", "S": "#DCE5F2", "P": "#FFC0D4", "R": "#B72A54", "N": "#FFC0D4"},"rows":["................", "..WW........WW..", "..WPW......WPW..", "..WPW......WPW..", "..WWW......WWW..", "...WWWWWWWWWW...", "..WWWWWWWWWWWW..", "..WWWRWWWWRWWW..", "..WWWRWWWWRWWW..", "..WWWWWPPWWWWW..", "..SWWWWWWWWWWS..", "...WWWWWWWWWW...", "....WWWWWWWW....", "....WWWWWWWW....", ".....WW..WW.....", "................"]},duck:{"pal":{"Y": "#FFD84A", "L": "#FFE884", "O": "#F28C28", "K": "#1B1B1B", "W": "#FFF4B8"},"rows":["................", ".....YYYYYY.....", "....YYYYYYYY....", "...YYKYYYYKYY...", "...YYYYYYYYYY...", "...YYYOOOOYYY...", "....YYOOOOYY....", ".....YYYYYY.....", "....YYYYYYYY....", "...YYYYYYYYYY...", ".LLYYYYYYYYYYLL.", ".LLYYYYYYYYYYLL.", "..YYYYYYYYYYYY..", "...YYYYYYYYYY...", "....OO....OO....", "................"]},fox:{"pal":{"O": "#F08A24", "D": "#B85A14", "W": "#FFF4E0", "K": "#2A1A12"},"rows":["................", "..O..........O..", "..DD........DD..", "..DOO......OOD..", ".DOOOOOOOOOOOOD.", ".DOOKOOOOOOKOOD.", ".OOOOOOOOOOOOOO.", "..OOOWWWWWWOOO..", "..OOWWWWWWWWOO..", ".OOOOWWWWWWOOOO.", "..DOOOOOOOOOOD..", "...DOOWWWWOOD...", "...DOOOOOOOOD...", "...DOO....OOD...", "..DDD......DDD..", "................"]},panda:{"pal":{"W": "#FFFFFF", "B": "#222228", "G": "#3A3A42", "P": "#FFB2C8"},"rows":["................", "..BB........BB..", "..BB........BB..", "..BBBBBBBBBBBB..", "..BBBBBBBBBBBB..", "..BGGWWWWWWGGB..", "..BGWKWWWWKGBB..", ".BBWWWWWWWWWWBB.", "..BBWWWPPWWWBB..", "...BWWWWWWWWB...", "....WWWWWWWW....", "...BBWWWWWWBB...", "..BBWWWWWWWWBB..", "..BBWW....WWBB..", "..BBB......BBB..", "................"]},dino:{"pal":{"G": "#5DBB63", "L": "#8CD88F", "D": "#3E8A45", "W": "#FFFFFF", "K": "#1A3A1E", "Y": "#FFE27A"},"rows":["................", "...G........G...", "..GLG......GLG..", "..GGGGGGGGGGGG..", "..GGGGGGGGGGGG..", "..GGKGGGGGGKGG..", "..GGGGGGGGGGGG..", "..GGGWWWWWWGGG..", "..GGGGWWWWGGGG..", "...DGGGGGGGGD...", "....DGGGGGGD....", "....DGGGGGGD....", "....DGG..GGD....", "....DD....DD....", "...DDD....DDD...", "................"]},jelly:{"pal":{"J": "#4FD6C8", "L": "#A8F4EC", "W": "#E8FFFF", "K": "#183A3A", "P": "#7FE0F8", "D": "#2FA89E"},"rows":["................", ".....LLLLLL.....", "...LLJJJJJJLL...", "..LJJJJJJJJJJL..", "..JJJJJJJJJJJJ..", "..JJKJJJJJJKJJ..", "..JJJJJPPJJJJJ..", "..DJJJJJJJJJJD..", "...DJJJJJJJJD...", "....JJJJJJJJ....", ".....PJ..JP.....", "....P..JJ..P....", ".....JJ..JJ.....", "....P..P..P.....", "................", "................"]},jellyfish:{"pal":{"P": "#E2A2F0", "L": "#F7C2F2", "D": "#B552C8", "W": "#FFFFFF", "K": "#2A2350", "C": "#8FE8FF"},"rows":["................", ".....LLLLLL.....", "...LLPPPPPPLL...", "..LPPPPPPPPPPL..", "..PPKPPPPKPPPP..", "..PPKPPPPPKPPP..", "..DDDDDDDDDDDD..", "...DCDCDCDCDC...", "....C..C..C..C..", "....C..C..C..C..", ".....C..C..C....", ".....C..C..C....", "......C..C......", "................", "................", "................"]},star:{"pal":{"Y": "#FFE45A", "D": "#F6C934", "W": "#FFF6B8", "K": "#4A3200", "P": "#FF9DB8"},"rows":[".......WW.......", "......YYYY......", "......YYYY......", ".....YYYYYY.....", "YYYYYYYYYYYYYYYY", ".YYYYYYYYYYYYYY.", "..YYKYYYYYYKYY..", "...YYKYPYYKYY...", "....YYYYYYYY....", "...YYYYYYYYYY...", "..YYYYY..YYYYY..", ".YYYY......YYYY.", ".YY..........YY.", "................", "................", "................"]}});return{LIST:t,KIND:{hat:"帽子",pet:"宠物",pre:"名字前缀",cape:"披风"},info:info,name:t=>{const e=info(t);return e?e.name:""},lights:function lights(t){const e=t&&t.player,o=e&&e.cosPet;return!o||!o.glow||performance.now()-(o.glowT||0)>1e3?[]:[{key:o,x:o.glow[0],y:o.glow[1],z:o.glow[2],L:12}]},owned:owned,has:t=>owned().includes(t),shown:shown,lookOf:lookOf,worn:worn,mine:function mine(t){const e=t&&t.player&&lookOf(t,t.player)||{};return{hat:e.hat||null,pet:e.pet||null,pre:e.pre||null}},drawOn:function drawOn(t,e,o,n,a,r,s){if(!shown(t,e,s))return;const i=t.renderer,l=i.gl,c=l.isEnabled(l.CULL_FACE);l.disable(l.CULL_FACE);try{const l=worn(t,e,"hat"),c=e.inv?e.inv.slots[36]:(e.armorItems||[])[0];if(l&&!c){const t=model(i,"hat",l);i.drawModel(t,t,o,{head:n&&n.head},a,r,s||{})}const p=s&&s.inv&&e===t.player&&"undefined"!=typeof Skins&&Skins.preview()&&worn(t,e,"pet");if(p){const t=model(i,"pet",p),e=M4.copy(o),n=performance.now();b[p]?M4.translate(e,-.68,b[p]+.05*Math.sin(n/560),-.15):m[p]?M4.translate(e,.5,1.15+.05*Math.sin(n/500),-.1):M4.translate(e,.45,.05*Math.abs(Math.sin(n/300)),-.1);const l=M[p]||D;M4.scale(e,l,l,l),petModel(i,t,e,petPose(null,n,p),u[p]?glowLight(a,n):a,r,s)}}catch(e){t.reportError&&t.reportError("decoration",e,!0)}finally{c&&l.enable(l.CULL_FACE)}},drawPetAt:function drawPetAt(t,e,o,n,a,r){if(!hasKey(h,e))return;const s=t.renderer,i=s.gl,l=i.isEnabled(i.CULL_FACE),c=performance.now();i.disable(i.CULL_FACE);try{const t=model(s,"pet",e),i=M4.copy(o),l=M[e]||D;M4.scale(i,l,l,l),petModel(s,t,i,petPose(null,c,e),u[e]?glowLight(n,c):n,a,r)}finally{l&&i.enable(i.CULL_FACE)}},drawIcon:function drawIcon(t,e,o,n,a,r){const[s,i]=String(e||"").split(":");t.save(),t.imageSmoothingEnabled=!1;try{if("cape"===s&&"undefined"!=typeof Capes){const e=a/16;Capes.drawFlat(t,i,Math.round(o+(a-10*e)/2),n,e,r)}else if("pre"===s){const e=hasKey(C,i)&&L[C[i].ch]();e&&(r&&(t.globalAlpha=.35),t.drawImage(e,0,0,16,16,o,n,a,a))}else hasKey(R,i)&&function drawPix(t,e,o,n,a,r){let s=e.rows,i=1;if(e.small){const o=t.getTransform?t.getTransform():null;i=o&&Math.hypot(o.a,o.b)||1;const n=a*i,whole=t=>Math.abs(n/t-Math.round(n/t))<1e-6&&n>=t;!whole(s.length)&&(whole(e.small.length)||n<2*s.length)&&(s=e.small)}const l=s.length,c=a/l,fl=t=>Math.floor(t*i+1e-6)/i;for(let a=0;a<l;a++)for(let i=0;i<s[a].length;i++){const l=e.pal[s[a][i]];if(!l)continue;const p=fl(o+i*c),h=fl(n+a*c);t.fillStyle=r?grey(l):l,t.fillRect(p,h,fl(o+(i+1)*c)-p,fl(n+(a+1)*c)-h)}}(t,R[i],o,n,a,r)}finally{t.restore()}},snap:function snap(t,e,o={}){const n=t&&t.renderer,a=n&&n.gl;if(!a||"string"!=typeof e||e.indexOf(":")<0)return null;const r=e.slice(0,e.indexOf(":")),s=e.slice(e.indexOf(":")+1),i=performance.now(),l=Math.PI/180,p=[1,1],f={tick:0,day:1,fogColor:[0,0,0],fogNear:1e8,fogFar:2e8,nightTint:[1,1,1],ambient:[.3,.3,.3]};let d=null,F=null,E=o.yaw??30,W=o.pitch??12;if("hat"===r&&hasKey(c,s)){const t=model(n,"hat",s);F=reachOf(n.models[t]),d=(e,o)=>n.drawModel(t,t,e,{},p,f,{vp:o,inv:!0})}else if("pet"===r&&hasKey(h,s)){const t=model(n,"pet",s);F=reachOf(n.models[t]),d=(e,o)=>petModel(n,t,e,petPose(null,i,s),u[s]?glowLight(p,i):p,f,{vp:o,inv:!0})}else if("cape"===r&&"undefined"!=typeof Capes&&Capes.get(s)){Capes.initModel(n);const t=Capes.texKey(n,s);if(!t)return null;F=[[-5/16,.5,1/16],[5/16,1.5,3/16]],E=o.yaw??200,W=o.pitch??6,d=(e,o)=>n.drawModel("cape",t,e,{cape:{rx:-6*l,rz:0,ry:0}},p,f,{vp:o,inv:!0})}if(!d||!F)return null;const m=o.w||360,b=o.h||360;if(!g.fb||g.w!==m||g.h!==b){g.fb&&(a.deleteFramebuffer(g.fb.ms),a.deleteFramebuffer(g.fb.rs),a.deleteRenderbuffer(g.fb.c),a.deleteRenderbuffer(g.fb.d),a.deleteTexture(g.fb.t));const t=Math.min(4,a.getParameter(a.MAX_SAMPLES)||4),e={ms:a.createFramebuffer(),rs:a.createFramebuffer(),c:a.createRenderbuffer(),d:a.createRenderbuffer(),t:a.createTexture()};a.bindRenderbuffer(a.RENDERBUFFER,e.c),a.renderbufferStorageMultisample(a.RENDERBUFFER,t,a.RGBA8,m,b),a.bindRenderbuffer(a.RENDERBUFFER,e.d),a.renderbufferStorageMultisample(a.RENDERBUFFER,t,a.DEPTH_COMPONENT24,m,b),a.bindFramebuffer(a.FRAMEBUFFER,e.ms),a.framebufferRenderbuffer(a.FRAMEBUFFER,a.COLOR_ATTACHMENT0,a.RENDERBUFFER,e.c),a.framebufferRenderbuffer(a.FRAMEBUFFER,a.DEPTH_ATTACHMENT,a.RENDERBUFFER,e.d),a.bindTexture(a.TEXTURE_2D,e.t),a.texImage2D(a.TEXTURE_2D,0,a.RGBA,m,b,0,a.RGBA,a.UNSIGNED_BYTE,null),a.bindFramebuffer(a.FRAMEBUFFER,e.rs),a.framebufferTexture2D(a.FRAMEBUFFER,a.COLOR_ATTACHMENT0,a.TEXTURE_2D,e.t,0),n.texEp=-1,g.fb=e,g.w=m,g.h=b,g.px=new Uint8Array(m*b*4)}const M=g.fb,D=a.getParameter(a.FRAMEBUFFER_BINDING),A=a.getParameter(a.VIEWPORT),C=a.getParameter(a.COLOR_CLEAR_VALUE),w=a.isEnabled(a.SCISSOR_TEST),L=a.isEnabled(a.DEPTH_TEST),y=a.isEnabled(a.CULL_FACE),R=a.isEnabled(a.BLEND),B=n.vp,x=n.camPos,G=n.fxOn;try{a.bindFramebuffer(a.FRAMEBUFFER,M.ms),a.viewport(0,0,m,b),a.disable(a.SCISSOR_TEST),a.clearColor(0,0,0,0),a.clear(a.COLOR_BUFFER_BIT|a.DEPTH_BUFFER_BIT),a.enable(a.DEPTH_TEST),a.depthFunc(a.LESS),a.disable(a.CULL_FACE),a.disable(a.BLEND);const t=m/b,e=M4.create();M4.ortho(e,-.5*t,.5*t,-.5,.5,-10,10),n.vp=e,n.camPos=[0,0,50],n.fxOn=!1;const r=[(F[0][0]+F[1][0])/2,(F[0][1]+F[1][1])/2,(F[0][2]+F[1][2])/2],s=Math.max(F[1][0]-F[0][0],F[1][1]-F[0][1],F[1][2]-F[0][2])||1,i=Math.min(.8*t,.8)/s*(o.zoom||1),pass=(t,o)=>{a.bindFramebuffer(a.FRAMEBUFFER,M.ms),a.clear(a.COLOR_BUFFER_BIT|a.DEPTH_BUFFER_BIT);const n=M4.create();M4.translate(n,t[0],t[1],0),M4.scale(n,i*o,i*o,i*o),M4.rotX(n,W*l),M4.rotY(n,E*l),M4.translate(n,-r[0],-r[1],-r[2]),d(n,e),a.bindFramebuffer(a.READ_FRAMEBUFFER,M.ms),a.bindFramebuffer(a.DRAW_FRAMEBUFFER,M.rs),a.blitFramebuffer(0,0,m,b,0,0,m,b,a.COLOR_BUFFER_BIT,a.NEAREST),a.bindFramebuffer(a.FRAMEBUFFER,M.rs),a.readPixels(0,0,m,b,a.RGBA,a.UNSIGNED_BYTE,g.px)},c=.5;pass([0,0],c);let p=m,h=-1,f=b,u=-1;const D=g.px;for(let t=0;t<b;t++)for(let e=0;e<m;e++)D[4*(t*m+e)+3]>8&&(e<p&&(p=e),e>h&&(h=e),t<f&&(f=t),t>u&&(u=t));if(h>=p){const e=o.fill||.86,n=(h-p+1)/m*t,a=(u-f+1)/b,r=Math.min(e*t/n,e/a);pass([-(((p+h+1)/2/m-.5)*t)*r,-((f+u+1)/2/b-.5)*r],c*r)}}catch(e){return t.reportError&&t.reportError("decoration snap",e,!0),null}finally{n.vp=B,n.camPos=x,n.fxOn=G,a.bindFramebuffer(a.FRAMEBUFFER,D),a.viewport(A[0],A[1],A[2],A[3]),a.clearColor(C[0],C[1],C[2],C[3]),w&&a.enable(a.SCISSOR_TEST),L||a.disable(a.DEPTH_TEST),y&&a.enable(a.CULL_FACE),R&&a.enable(a.BLEND)}const k=g.px;for(let t=0;t<k.length;t+=4){const e=k[t+3];if(e>0&&e<255){const o=255/e;k[t]=Math.min(255,k[t]*o),k[t+1]=Math.min(255,k[t+1]*o),k[t+2]=Math.min(255,k[t+2]*o)}}const v=document.createElement("canvas");v.width=m,v.height=b;const K=v.getContext("2d"),T=K.createImageData(m,b);for(let t=0;t<b;t++)T.data.set(k.subarray((b-1-t)*m*4,(b-t)*m*4),t*m*4);return K.putImageData(T,0,0),v},openWardrobe:function openWardrobe(t,e,o){const n=new WardrobeScreen(t,e),a=String(o||"").split(":")[0];return["skin","cape","hat","pet","pre"].includes(a)&&(n.tab=a),t.ui.open(n),n},tagName:function tagName(t,e,o){return t&&e&&(e===t.player||"player"===e.type)&&shown(t,e)?prefixed(t,e,o):o},preName:function preName(t,e){if(!t||!e)return e;const o=t.net&&t.net.name||"undefined"!=typeof Account&&Account.loggedIn&&Account.name;if(e===o)return shown(t,t.player)?prefixed(t,t.player,e):e;if(!shown(t,null))return e;const n=(t.entities||[]).find(t=>"player"===t.type&&t.name===e),a=n&&n.look||t.net&&t.net.looks&&t.net.looks.get(e)||null;return a?prefixed(t,n,e,a):e},PRE_CHAR:C.potato.ch,preChar:t=>hasKey(C,t)?C[t].ch:""}})();
