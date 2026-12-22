// Scoped to the studio shadow root. No remote assets.
export const css=`*{box-sizing:border-box}
 :host{color-scheme:dark;--bg:#141414;--panel:#1e1e1d;--line:#343432;--mut:#aaa9a4;--gold:#ffdb72;--mint:#97d7b5}

:host{margin:0;background:#090909;color:#f3f2ec;font:14px/1.6 system-ui,'Noto Sans CJK KR',sans-serif;word-break:keep-all;overflow-wrap:anywhere}

button,input,select,textarea{font:inherit;color:inherit;background:transparent;border:none}
button,select{cursor:pointer}
button{display:inline-flex;align-items:center;justify-content:center;gap:8px;padding:9px 13px;border-radius:9px;transition:background .16s}
button:hover{background:#ffffff0d}
button:active{transform:translateY(1px)}
:focus-visible{outline:2px solid var(--gold);outline-offset:2px}
svg{width:19px;height:19px;flex:none;vertical-align:middle}
h1,h2,h3,p{margin:0}
h1{font-size:27px;letter-spacing:-1px}
h2{font-size:17px;letter-spacing:-.5px}
h3{font-size:15px}
p{color:#cdccc5;line-height:1.8}
small,.sub{color:var(--mut);font-size:12px}
.mono,time,.cap{font:12px/1.5 'SFMono-Regular',Consolas,monospace;letter-spacing:1px;font-variant-numeric:tabular-nums}
.cap{font-size:11px;font-weight:bold;letter-spacing:1.8px;color:var(--gold)}
.gold{color:var(--gold)}
.mint{color:var(--mint)}

.row,.between,.start{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
.between{justify-content:space-between}
.start{align-items:flex-start;flex-wrap:nowrap}
.row svg{color:var(--mut)}
.grow{flex:1;min-width:0}

#wrap{max-width:1600px;margin:auto;container-type:inline-size;background:var(--bg);min-height:100dvh}
#wrap.phone{max-width:410px;box-shadow:0 0 50px #000}
#wrap.wide{width:1200px}

#shell{display:grid;grid-template-columns:215px minmax(0,1fr)}
aside{height:100dvh;position:sticky;top:0;background:#191918;border-right:1px solid var(--line);padding:25px 15px;display:flex;flex-direction:column;overflow:auto}
.brand{display:flex;gap:12px;align-items:center;font-size:20px;letter-spacing:-.8px;font-weight:800;padding:0 10px}
.brand svg{width:32px;height:32px;color:var(--gold)}
.brand small{display:block;font:10px monospace;letter-spacing:2px;color:var(--mut)}
nav{margin-top:32px}
nav button{width:100%;justify-content:flex-start;gap:14px;padding:12px 15px;margin-bottom:4px;color:#bcbcb6;font-weight:500}
nav button.on,.sel{color:var(--gold);background:#ffda7017}
nav .cap{display:block;padding:0 14px 10px;color:#878681}
nav .cap:nth-of-type(2){margin-top:22px}
.foot{margin-top:auto;padding:22px 9px 0}
.foot div{border-top:1px solid var(--line);padding-top:14px}

header{padding:14px 3.8%;border-bottom:1px solid var(--line);background:#181817}
.dot{display:inline-block;background:var(--mint);height:7px;width:7px;border-radius:100%;box-shadow:0 0 9px #97d7b547}
.btn,select,.seg{border:1px solid #3b3b37;background:#282826;border-radius:9px}
.btn,.primary{font-size:13px;font-weight:650}
.primary,.primary:hover{background:var(--gold);color:#211c10}
.primary:hover{filter:brightness(1.06)}
.seg{display:inline-flex;padding:3px}
.seg button{padding:5px 10px;font-size:12px;color:var(--mut)}
.seg .on{background:#464540;color:white;border-radius:6px}
.seg svg{width:16px}
.icon{padding:9px;color:var(--mut)}
.switch{width:40px;height:24px;border-radius:20px;padding:4px;background:#555;justify-content:flex-start}
.switch:before{content:"";width:16px;height:16px;border-radius:50%;background:white}
.switch.y{background:var(--gold);justify-content:flex-end}
.switch.y:before{background:#211f19}

main{margin:auto;max-width:1350px;padding:25px 3.8% 48px}
#title{margin-bottom:19px}
.grid,.cols{display:grid;grid-template-columns:minmax(0,1.15fr) minmax(0,1fr);gap:17px}
.cols{grid-template-columns:repeat(2,minmax(0,1fr))}
.stack{display:grid;gap:17px;min-width:0;grid-template-columns:100%}
.card{background:var(--panel);border:1px solid var(--line);border-radius:15px;padding:21px 23px;min-width:0}
.hd{display:flex;align-items:center;gap:10px;margin-bottom:18px}
.hd>svg,.hd button:hover,.item:hover>svg{color:var(--gold)}
.hd button{margin-left:auto;color:var(--mut);font-size:12px;padding:5px}
.hd button svg{width:14px}
.tag{display:inline-block;font-size:12px;background:#ffffff09;border:1px solid #ffffff12;padding:3px 9px;border-radius:6px}
.tag.gold{background:#ffdb7212;border-color:#ffdb7222}
.signal{display:grid;grid-template-columns:80px 1fr 39px;gap:14px;align-items:center;color:#c9c8c2;font-size:13px;margin:11px 0}
.bar{height:7px;background:#353532;border-radius:5px;overflow:hidden}
.bar b{display:block;background:var(--gold);border-radius:5px;height:100%}
.signal time{text-align:right}
.quote{border-left:2px solid var(--gold);padding:4px 0 4px 15px;font-size:15px;line-height:1.85;margin:16px 0;color:#eeeae0}
.sep{margin:17px 0;border:0;border-top:1px solid var(--line)}
.item,.field{display:flex;gap:15px;align-items:center;width:100%;text-align:left;padding:15px 0;border-top:1px solid var(--line);border-radius:0;justify-content:space-between}
.item:first-child,.field:first-child{border:none}
.item:last-child,.field:last-child{padding-bottom:5px}
.item svg{color:#92918b;width:16px}
.item time{color:var(--gold);flex:none}
.item p{font-size:13px}
.item .grow{display:block}
.item{text-align:left}
.avatar{font:italic 26px Georgia;background:linear-gradient(145deg,#443b2b,#27231c);border:1px solid #635439;border-radius:50%;width:49px;height:49px;display:grid;place-items:center;color:var(--gold);flex:none}
.center{text-align:center;padding:55px 20px}
.center svg.big{width:55px;height:55px;color:var(--gold);margin:15px}
.center p{margin:13px 0 25px}
.field select{padding:9px;max-width:55%}
textarea,input[type=text]{width:100%;background:#141413;border:1px solid #464641;border-radius:8px;padding:12px;margin:6px 0 13px}
textarea{min-height:115px;resize:vertical}
dialog{background:#1f1f1d;border:1px solid #46463e;color:inherit;border-radius:17px;padding:22px;width:min(92%,495px);max-height:88dvh;overflow:auto}
dialog::backdrop{background:#000a;backdrop-filter:blur(5px)}
dialog h2{font-size:19px}
#toast{position:fixed;bottom:100px;left:50%;transform:translate(-50%);background:#ffe398;color:#211e13;border-radius:12px;padding:11px 19px;box-shadow:0 8px 40px #0006;z-index:20;max-width:90%;width:max-content}
#toast:empty,.mob{display:none}
.tabs{display:flex;gap:6px;flex-wrap:wrap}
.tabs button{font-size:13px}
.chat{max-width:620px;margin:auto}
.bubble{border-radius:17px;background:#272725;padding:18px;margin:18px 0;max-width:88%}
.mine{margin-left:auto;background:#393224}
.mini{box-shadow:0 12px 38px #0005;border-color:#746341}

@container(max-width:1000px){#shell{grid-template-columns:175px minmax(0,1fr)}
aside{padding:22px 9px}
.brand{font-size:17px}
.card{padding:17px}
.grid{grid-template-columns:1fr 1fr}
.signal{gap:7px;grid-template-columns:66px 1fr 36px}
.hero{padding:27px}
.hero .btn{display:none}
.desktoplabel{display:none}
}

@container(max-width:800px){#shell{display:block}
aside,.desk{display:none}
.mob{display:flex}
header{padding:10px 4%}
.brand{font-size:16px;padding:0;gap:7px}
.brand svg{width:25px}
.brand small{display:none}
main{padding:17px 4% calc(95px + env(safe-area-inset-bottom))}
h1{font-size:23px}
#title{margin-bottom:13px}
.hero{height:243px;padding:22px;background-position:62% center}
.hero:before,.hero:after{inset:10px}
.hero .row{font-size:12px;gap:6px}
.hero .cap{letter-spacing:1px}
.hero h1{font-size:26px}
.grid,.cols{grid-template-columns:100%}
.stack,.grid,.cols{gap:13px}
.card{padding:18px}
.dock{position:sticky;bottom:0;background:#1c1c1bf7;z-index:5;border-top:1px solid #41413d;padding:5px 0 calc(6px + env(safe-area-inset-bottom));justify-content:space-around}
.dock button{flex-direction:column;font-size:11px;gap:3px;padding:6px 4px;min-width:17%;color:var(--mut)}
.dock .on{color:var(--gold)}
.dock svg{width:21px;height:21px}
.field{gap:8px}
.item{gap:10px}
.item .tag{font-size:11px}
.hd{margin-bottom:12px}
.seg button{padding:6px}
.item time{letter-spacing:0}
#shell{min-height:100dvh;display:flex;flex-direction:column}
#shell>section{flex:1}
.hero .mono{font-size:11px}
.hero .row svg{width:14px}
.item .avatar{width:40px;height:40px}
.hero h1{line-height:1.35;margin:10px 0}
}

@container(max-width:390px){.brand{font-size:14px}
.hero h1{font-size:23px}
.brand svg{width:21px}
.hero .row{font-size:11px}
.hero .row .septext{display:none}
.card{padding:15px}
.btn{padding:9px}
.mono{letter-spacing:0}
.hd h2{font-size:16px}
.field{font-size:13px}
.tag{font-size:11px}
.between{gap:7px}
}

#wrap{--gold:#ffd65c;--mut:#b8b5ac;--line:#393834;--panel:#222220;--bg:#161615;--ink:#27251f;--paper:#f1ead9;--type:'Courier New',monospace}

#shell>section{min-width:0}

#wrap[data-look="2"] main{background-image:radial-gradient(#ede7da0d .85px,transparent 1px);background-size:11px 11px}

#shell .card{border-radius:9px;position:relative}

#shell .brand{font-weight:900;letter-spacing:-.85px}

#shell .brand svg{background:var(--gold);color:#171713;box-sizing:content-box;padding:7px;border-radius:7px;width:24px;height:24px;stroke-width:2}

#shell .brand small{margin-top:2px;letter-spacing:1.7px}

header .row{gap:9px}
#shell header{min-height:65px}

#shell #title{align-items:center;margin-bottom:20px}

.looks{display:flex;gap:4px;border:1px solid var(--line);border-radius:9px;padding:4px;background:var(--panel)}

.looks button{padding:8px 13px;border-radius:6px;font-weight:650;color:var(--mut);font-size:13px}

.looks button i{font:11px var(--type);opacity:.8}

.looks .chosen{background:var(--gold);color:#262317}

.prod{position:relative;overflow:hidden;border-radius:10px;background:#252522;color:#faf9ed;border:1px solid #474641;box-shadow:0 7px 18px #0002}

.slate{display:flex;align-items:center;justify-content:space-between;background:#262623;color:#fff8e6;padding:13px 22px;gap:8px}

.stripes{height:21px;background:repeating-linear-gradient(124deg,#232321 0 37px,#efe9d9 38px 67px);border-bottom:2px solid #0e0e0e}

.slate .mono{letter-spacing:1.5px;font-weight:bold}
.slate .dot{background:#ff6252;box-shadow:0 0 8px #ff625270;margin-right:6px}

.paper{display:grid;grid-template-columns:minmax(0,1fr) minmax(245px,32%);align-items:stretch;gap:22px;padding:24px 28px;background:radial-gradient(#715f3010 .7px,transparent 1px) 0 0 / 4px 4px,var(--paper);color:var(--ink)}

.paper .cap{color:inherit;letter-spacing:2px;font-family:var(--type)}

.paper h2{font-family:Georgia,'Noto Serif CJK KR',serif;font-weight:900;font-size:clamp(25px,2.6cqw,39px);letter-spacing:-1.5px;line-height:1.5;margin:10px 0}

.paper .row svg{color:inherit;width:16px}

.meta{display:grid;grid-template-columns:1fr 1fr;border:1.5px solid currentColor;align-self:center;text-align:center}

.meta>div{padding:11px 6px 6px}
.meta>div+div{border-left:1px solid currentColor}

.meta b{display:block;font:bold 40px/1.2 var(--type);letter-spacing:-2px}

.meta button{grid-column:span 2;border-top:1px solid currentColor;border-radius:0;font-weight:700;font-size:13px}

.meta button:hover,.paper button:hover{background:#8882}

.mark{display:inline-block;background:#ffda63;color:#292412;padding:3px 10px;transform:rotate(-1.6deg);font:bold 11px var(--type);letter-spacing:1.5px}

.print{display:flex;gap:12px;align-items:center;font-size:12px;flex-wrap:wrap}
.print b{font-family:var(--type);font-size:12px;letter-spacing:1px}

.production{display:flex;gap:12px;flex-wrap:wrap;align-items:center;font-weight:700}

.production button{font-size:13px}

.film{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));background:#141412;padding:18px 6px;gap:5px;position:relative;border-radius:5px}

.film:before,.film:after,.perf:before,.perf:after{content:"";position:absolute;left:6px;right:6px;top:5px;height:7px;background:repeating-linear-gradient(to right,#c5bfa7 0 9px,transparent 9px 20px);opacity:.65}

.film:after,.perf:after{top:auto;bottom:5px}

.film button{border-radius:1px;display:block;text-align:left;background:#302f2b;color:#faf7e9;padding:13px;min-width:0}

.film button:hover{background:#454337}
.film time{color:#fcda72;display:block;margin-bottom:5px;font-size:11px}

.film b{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:13px}

#wrap .film button:last-child{border:1px solid #fbd463}

#shell .avatar{border-radius:4px;width:47px;height:58px;box-shadow:0 2px 4px #0003;transform:rotate(-3deg);border:3px solid #f4efdf;outline:1px solid #665d49;background:linear-gradient(135deg,#48463c,#27261e);color:#ffe29a}

.stamp{display:block;width:max-content;margin:12px auto;border:3px double currentColor;color:#d37565;font:bold 17px var(--type);transform:rotate(-6deg);letter-spacing:3px;padding:5px 12px;opacity:.9}

#shell .center{background:linear-gradient(152deg,transparent 49.7%,#91857733 50%,transparent 50.3%) left top /50% 85px no-repeat,linear-gradient(208deg,transparent 49.7%,#91857733 50%,transparent 50.3%) right top /50% 85px no-repeat,var(--panel)}

#shell .center .big{width:33px;height:33px}

[data-look="2"] .grid>.card:first-child,[data-look="1"] .card,[data-look="2"] .sheet{--panel:#f3eddd;--mut:#645e50;--gold:#76500a;--line:#bdb4a0;background:var(--panel);color:#2b291e;box-shadow:0 3px 0 #a4977c,0 6px 13px #0002}

:is([data-look="1"],[data-look="2"]) .grid>.card:first-child .quote,[data-look="1"] .quote,[data-look="2"] .sheet .quote{color:#27251e;border-left-color:#e5b431;background:repeating-linear-gradient(transparent 0 27px,#74663f30 27px 28px);line-height:28px}

:is([data-look="1"],[data-look="2"]) .grid>.card:first-child :is(p,.item svg),[data-look="1"] p,[data-look="2"] .sheet p{color:#555045}

:is([data-look="1"],[data-look="2"]) .grid>.card:first-child .tag,[data-look="1"] .tag{background:#46391110;border-color:#9c8f713d}

:is([data-look="1"],[data-look="2"]) .grid>.card:first-child .tag.gold,[data-look="1"] .tag.gold{background:#ffde72;color:#312909}

#shell .grid>.card:first-child .btn,[data-look="1"] :is(.btn,select,.seg){background:#2d2c27;color:#fcf7e6}

#shell .grid>.card:first-child .hd button:hover,[data-look="1"] button:hover{background:#8670371a}

#shell .sheet .hd button{color:#6f654d}

.sheet{margin-top:4px}

.sheet:before{content:'';width:74px;height:19px;background:#ffda65d9;position:absolute;top:-8px;left:42%;transform:rotate(-3deg)}

@container(max-width:1000px){.paper{padding:19px;gap:14px}
.production button{font-size:12px;padding:7px}
.paper .row{font-size:12px}
.looks button{padding:7px 10px}
}

@container(max-width:800px){#shell .brand svg{padding:5px;width:21px;height:21px}
#shell header{min-height:55px}
#shell #title{gap:10px;margin-bottom:13px}
.looks{width:100%;display:grid;grid-template-columns:repeat(3,1fr)}
.looks button{padding:9px 1px;gap:4px;font-size:12px}
.looks button i{font-size:10px}
.paper{grid-template-columns:1fr;gap:16px;padding:17px}
.paper h2{font-size:24px;line-height:1.4}
.meta{display:flex;align-items:stretch}
.meta>div,.meta button{flex:1;padding:8px 4px}
.meta b{font-size:24px}
.meta button{border:0;border-left:1px solid currentColor;font-size:12px}
.meta .cap{font-size:10px}
.slate{padding:10px 15px}
.slate .mono{font-size:11px;letter-spacing:.8px}
.stripes{height:14px}
.film button{padding:9px 5px}
.film b{font-size:12px}
.film time{font-size:10px;letter-spacing:0}
.paper .row{gap:7px}
.paper .row svg{width:14px}
[data-look="0"] .grid{grid-template-columns:100%}
[data-look="0"] .paper{padding-block:14px 28px}
.production{gap:3px}
.paper .print{font-size:11px;gap:7px}
.looks button{min-height:39px}
.card .field .sub{min-width:48px}
}

@container(max-width:360px){.looks button i{display:none}
.looks button{font-size:12px}
.paper h2{font-size:21px}
.meta button svg{display:none}
.paper .row{font-size:11px}
.production button{font-size:11px}
.film{gap:3px}
.film time{font-size:9px}
.hd{gap:6px}
.brand{font-size:14px}
}

#wrap[data-page="7"] main .item{border-top-style:dashed}

#wrap[data-page="7"] main .item time{border:1px solid var(--line);padding:4px;border-radius:4px}

#wrap[data-page="3"] main .stack>.card:first-child{border-left:4px solid #e5b431}

#wrap[data-page="2"] main .item time{padding-left:10px;border-left:3px solid #c8a547}

#wrap[data-page="5"] .sheet .quote{font-size:16px;line-height:28px}

#wrap[data-page="1"] main .grid .card{align-self:start}

#wrap .card .hd button{min-height:34px}

#wrap .paper .row{font-weight:500}

@container(max-width:800px){.dock{padding-bottom:max(7px,env(safe-area-inset-bottom))}
.dock button{min-height:51px}
.item .grow{overflow-wrap:anywhere}
#shell .card{padding:16px}
#shell .center{padding:42px 16px}
.production{justify-content:space-between;width:100%}
}


#wrap[data-look="2"]{--bg:#efe5d0}

#wrap[data-look="2"] main{background-image:radial-gradient(#85662e1a .85px,transparent 1px)}

#wrap[data-look="2"] :is(#title h1,.chat>.between h2,.tabs button){color:#2a261e}

#wrap[data-look="2"] .tabs button.sel{background:#ffda68}

#wrap[data-look="2"] .tabs button:not(.sel):hover{background:#62480014}

:is(#wrap[data-look="2"],#modal){color-scheme:light;--panel:#fffaf0;--mut:#655c4b;--line:#d7c9ae;--gold:#78500b;--paper:#fff8e7;--mint:#316e52;color:#302a20}

:is(#wrap[data-look="2"],#modal) :is(header,aside,.dock),#modal{color:#302a20;background:#fcf6e7;border-color:#d5c7aa}

:is(#wrap[data-look="2"],#modal) .dock{box-shadow:0 -4px 14px #7450190e}

:is(#wrap[data-look="2"],#modal) :is(.card,.sheet,.grid>.card:first-child){--panel:#fffaf0;--mut:#655c4b;--line:#d7c9ae;--gold:#78500b;background-color:var(--panel);border-color:#d7c9ae;color:#302a20;box-shadow:0 2px 0 #cbbb9c,0 5px 14px #694a1710}

:is(#wrap[data-look="2"],#modal) :is(p,.signal,.item svg,.quote,nav button,.dock button,.hd button,.seg button,.cap){color:#564c39}

:is(#wrap[data-look="2"],#modal) .quote{border-left-color:#d6a22f}

:is(#wrap[data-look="2"],#modal) :is(.brand svg,.switch.y,.primary,.looks .chosen,nav button.on,.dock button.on,.seg .on,.sel,.tag.gold){background:#ffda68;color:#34280d;border-color:#e7bd4d}

:is(#wrap[data-look="2"],#modal) :is(.looks,.seg,.btn,select,.tag,textarea,input[type=text]),#wrap[data-look="2"] #shell .grid>.card:first-child .btn{background:#fff8e7;color:#433926;border-color:#ccbd9e}

:is(#wrap[data-look="2"],#modal) :is(.tag.gold,.looks .chosen,.seg .on){background:#ffda68;color:#302714}

:is(#wrap[data-look="2"],#modal) .switch:not(.y){background:#c4b79e}

:is(#wrap[data-look="2"],#modal) .switch.y:before{background:#644a1d}

:is(#wrap[data-look="2"],#modal) .prod{background:#fff8e7;border-color:#c4b697;box-shadow:0 3px 0 #bdad8e,0 5px 14px #694a1710}

:is(#wrap[data-look="2"],#modal) .slate{background:#f8efd9;color:#3a301c;border-bottom:1px solid #d4c4a2}

:is(#wrap[data-look="2"],#modal) .stripes{background:repeating-linear-gradient(124deg,#665739 0 37px,#fff6de 38px 67px);border-bottom:1px solid #b1a17e}

:is(#wrap[data-look="2"],#modal) .bar{background:#ece2cd}

:is(#wrap[data-look="2"],#modal) .bar b{background:#b88216}

:is(#wrap[data-look="2"],#modal) .bar b[style*="opacity:1"]{background:#eca916}

:is(#wrap[data-look="2"],#modal) .film{background:#e4d5b5;box-shadow:inset 0 0 0 1px #c5b38b}

:is(#wrap[data-look="2"],#modal) .film:before,:is(#wrap[data-look="2"],#modal) .film:after{background:repeating-linear-gradient(to right,#fffdf6 0 9px,transparent 9px 20px);opacity:1}

:is(#wrap[data-look="2"],#modal) .film button{background:#fffbf0;color:#322b20;box-shadow:inset 0 0 0 1px #cdbd9b}

:is(#wrap[data-look="2"],#modal) .film button:last-child{border-color:#c99421;background:#ffe69a;box-shadow:none}

:is(#wrap[data-look="2"],#modal) .film time{color:#76500e}

:is(#wrap[data-look="2"],#modal) .film button:hover,:is(#wrap[data-look="2"],#modal) button:not(.switch):not(.primary):not(.on):not(.chosen):hover{background-color:#f8e8b8}

:is(#wrap[data-look="2"],#modal) .bubble{background:#fffaf0;color:#30291b}

:is(#wrap[data-look="2"],#modal) .mine{background:#ffedb3}

:is(#wrap[data-look="2"],#modal) #shell .avatar{background:linear-gradient(135deg,#ffefa9,#efcc7d);color:#5b410c;outline-color:#ceba90}

:is(#wrap[data-look="2"],#modal) .stamp{color:#a94730}

:is(#wrap[data-look="2"],#modal) :focus-visible{outline-color:#8d6612}

:host{all:initial;color:#30291e;font:14px/1.6 system-ui,sans-serif;word-break:keep-all;overflow-wrap:anywhere;color-scheme:light;--line:#d7c9ae;--mut:#655c4b;--gold:#78500b;--mint:#316e52;--panel:#fffaf0}

dialog:not([open]),[hidden]{display:none!important}

#desk{background:#efe5d0;margin:auto;padding:0;border:0;border-radius:18px;max-height:none;max-width:none;width:min(1230px,96vw);height:min(930px,95dvh);box-shadow:0 16px 55px #100e0933;overscroll-behavior:contain;scrollbar-color:#c3b089 #f4ecda}

#wrap,#shell{min-height:100%}

#desk #wrap{min-height:100%;max-width:none}

#desk aside{height:min(930px,95dvh)}

#shell>section{min-width:0}

#desk header{padding:12px 3%;gap:7px}

#desk .hd{flex-wrap:wrap}

#desk .hd button{padding:6px}

#desk main{padding-top:18px}

#desk .prod .slate{font-variant-numeric:tabular-nums}

#desk .mono{max-width:100%;overflow-wrap:anywhere}

#desk .brand{font-size:18px}

#desk .production{align-items:center}

#desk .production h1{line-height:1.3}

#desk .field select{min-height:43px}

#desk .filter{display:flex;flex-wrap:wrap;gap:4px}

#desk .paper h2{overflow-wrap:anywhere;font-family:Georgia,'Noto Serif CJK KR','Batang',serif}

#desk .item{min-height:46px}

#desk .item p{white-space:pre-line}

#desk .item .tag{flex:none}

#desk .smallprint{font-size:12px;color:#675f4e}

#desk .castname{min-width:0;overflow-wrap:anywhere}

#desk .stack>*,#desk .cols>*,#desk .grid>*{min-width:0}

#desk .role{font-weight:650}

#desk.compact{width:min(410px,96vw);height:fit-content;max-height:92dvh;border-radius:14px}

#desk.compact #wrap{min-height:0}

#desk.compact #shell{min-height:0}

#desk.compact main{padding-bottom:17px}

#modal{position:fixed;top:0;bottom:0;left:0;right:0;height:fit-content;margin:auto;overscroll-behavior:contain;max-height:89dvh;width:min(94vw,520px)}

#modal form label{font-weight:600;margin:7px 0;display:block}

#modal form :is(input,textarea,select){font-weight:400;font-size:16px}

#modal textarea{min-height:110px;font-size:16px}

#modal .large{height:38dvh}

#modal select{min-height:42px;padding:6px;width:100%}

#modal .body{white-space:pre-wrap;font-size:14px;margin:10px 0}

#desk .note,#modal .note{padding:10px;background:#f5e9ce;border-radius:8px;font-size:13px;line-height:1.7}

#modal .stamp{max-width:100%}

#desk button:disabled{opacity:.6;cursor:wait}

#toast{position:sticky;bottom:85px;left:0;margin:-56px auto 0;transform:none;text-align:center}

#modal .notice{color:#903718}

#desk .paper .cap{color:#433623}

#desk .dock{box-shadow:0 -2px 10px #57492112}

#desk .blank{padding:10px 0;max-width:60ch}

#desk .badge{background:#f7edcc;border-radius:6px;padding:5px 9px}

#desk .task .switch{flex-shrink:0}

@media(max-width:820px){#desk:not(.compact){height:100dvh;width:100vw;border-radius:0;padding-top:env(safe-area-inset-top)}
}

@container(max-width:800px){
 #desk:not(.compact) #shell{min-height:calc(100dvh - env(safe-area-inset-top,0px));display:flex;flex-direction:column}
 #desk:not(.compact) #shell>section{flex:1}
 #desk:not(.compact) main{padding-bottom:24px}

 #desk #shell .brand{font-size:15px}

 #desk .brand svg{box-sizing:border-box;width:27px;height:27px}

 #desk #shell .dock{flex:none}

 #desk header .row{gap:6px}

 #desk header .row button:not(.switch){min-height:40px}

 #desk .item .avatar{width:36px;height:43px}

 #desk .row{gap:8px}

 #desk .paper .meta{min-width:0}

 #desk .hd{gap:7px}

 #desk .field select{max-width:55%}

 #desk .film b{white-space:normal;overflow-wrap:anywhere;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}

 #desk .film button{padding:8px 6px}

 #desk .film time{font-size:11px}

 #desk .paper h2{font-size:23px}

}
/* Quick controls share the warm film stock and typography of the full desk. */
#desk.compact{width:min(440px,96vw);max-height:94dvh}
#desk.compact header{padding:9px 14px;position:sticky;top:0;z-index:3}
#desk.compact main{padding:12px}
#desk.compact #shell .card{padding:15px}
#desk .quick{gap:12px}
#desk .quickTop{overflow:hidden;position:relative;padding-top:26px!important}
#desk .quickTop:before{content:"";position:absolute;inset:0 0 auto;height:9px;background:repeating-linear-gradient(122deg,#796542 0 24px,#ffedbd 25px 48px)}
#desk .quickTop h2{font-size:18px;letter-spacing:-.4px}
#desk .takeActions{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:9px;margin:11px 0 6px}
#desk .take{min-width:0;display:grid;justify-content:stretch;text-align:left;padding:11px 12px 10px;gap:6px;border-radius:11px;color:#564a37;border:1px solid #ddcfb1;background:#f9f0de}
#desk .take span,#desk .take b{display:flex;align-items:center;gap:6px}
#desk .take span{font-size:12px;font-weight:600}
#desk .take svg{height:16px;width:16px}
#desk .take b{font-size:16px;letter-spacing:-.5px;justify-content:space-between}
#desk .take b:after{content:"";height:18px;flex:0 0 32px;background:radial-gradient(circle at 9px center,#fffaf0 0 6px,transparent 6.6px),#b5a887;border-radius:20px}
#desk #wrap .take.live{background:#ffdd77;color:#392d13;border-color:#dfb342}
#desk #wrap .take.live:hover{background:#ffda68}
#desk .take.live b:after{background:radial-gradient(circle at 23px center,#fff9dc 0 6px,transparent 6.6px),#71531a}
#desk .miniStatus{font-size:12px;color:#65583c;margin:8px 0}
#desk .apply{width:100%;margin-bottom:6px}
#desk .takeTools{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;margin-top:10px}
#desk .takeTools button{padding:7px 2px;min-height:40px}
#desk .miniBrief{font-size:13px;line-height:1.65;border-left:3px solid #d6a22f;padding-left:10px;margin:12px 0}
#desk .miniBrief small{display:block;margin-top:4px}
#desk .quickFields .field{padding:6px 0;min-height:48px;font-size:13px}
#desk .quickFields .field select{padding:6px 9px;min-height:39px}
#desk .quickFields small{display:block;margin-top:9px}
#desk .route,#modal .route{font-size:13px;font-weight:650;color:#795713;padding:6px 5px;gap:3px;min-height:40px}
#desk .route svg{color:inherit;width:14px}
#modal .defaults{border:1px solid var(--line);border-radius:12px;background:#fffbf3;padding:14px;margin:14px 0}
#modal .defaults label{display:flex;align-items:center;gap:5px;padding:8px 0;margin-bottom:6px}
#modal input[type=checkbox]{width:20px;height:20px;accent-color:#956312}
#modal .defaults p{margin-top:5px;font-size:13px}
#modal select{max-width:100%}
#modal .verdict{font-weight:650;line-height:1.7;padding:12px 14px;background:#ffefbf;border-radius:0 10px 10px 0;border-left:3px solid #d6a22f;color:#463415}
#modal .execution{font-size:13px;color:var(--mut);margin:9px 0 17px}
#modal .delivery{font-size:13px;margin:11px 0}
#modal .guard{margin:0 0 14px;padding:9px 12px 0;border:1px solid #d8cbae;border-radius:10px;font-size:13px;color:#594524;background:#fff9e9;overflow-wrap:anywhere}
#modal .guard.warn,#desk .guardAlert{background:#fff0df;color:#883812;border:1px solid #eab58c}
#desk .guardAlert{display:inline-block;max-width:100%;padding:5px 9px;border-radius:8px;font-size:12px;font-weight:650;white-space:normal}
#modal .guard p{margin:5px 0 0;line-height:1.65}
#modal .guard summary{cursor:pointer;min-height:42px;padding:10px 0;color:inherit}
#modal .guard small{display:block;line-height:1.8;margin-bottom:10px}
#modal .reasons,.counts{display:flex;gap:6px;flex-wrap:wrap;margin:14px 0}
#modal .counts{justify-content:space-between;border-block:1px solid var(--line);padding:10px 0;font-size:12px;color:#65583c;font-variant-numeric:tabular-nums}
#modal .hints,#desk .hints{margin-top:12px;border:1px solid var(--line);border-radius:10px;padding:0 12px;background:#fff9e9}
.hints summary{cursor:pointer;min-height:44px;padding:11px 0;font-size:13px;font-weight:650;color:#78500b}
.hints[open]{padding-bottom:10px!important}
.hints .between{padding:5px 0;font-size:13px}
.hints h3{font-size:12px;letter-spacing:.2px;margin:9px 0 4px;color:#83601b}
.hints small{display:block;margin-top:8px}
.measure .signal{grid-template-columns:82px minmax(20px,1fr) 38px;gap:8px}
.measure .diff{grid-template-columns:82px minmax(20px,1fr) 38px 42px}
.measure .signal time,.measure .signal small{letter-spacing:0;font-size:12px;text-align:right;font-variant-numeric:tabular-nums}
#modal .large{height:clamp(135px,29dvh,270px);line-height:1.6;font-size:14px}
@media(max-width:390px){
 #modal{padding:16px}
 #desk.compact #shell .card{padding:12px}
 #desk.compact header{padding:7px 10px}
 #desk.compact .brand{gap:5px}
 #desk.compact .take{padding:9px 8px}
 #desk .take b{font-size:14px}
 .measure .signal{gap:5px;font-size:12px}
 #modal .defaults .row{gap:5px}
 #modal .defaults button{padding-inline:7px}
}
@media(max-width:335px){
 #desk.compact #shell .brand{font-size:13px}
 #desk.compact #shell header .row{gap:0}
 #desk .take b:after{display:none}
}

/* World management: independent status, daily tools and connection controls. */
#desk .wk-card .hd{flex-wrap:nowrap;gap:0}
#desk .wk-card .hd>svg{margin-right:8px}
#desk .wk-card .hd button svg{margin-left:5px}
#desk .wk-card .hd h2{flex:1;min-width:0;overflow-wrap:anywhere;line-height:1.5}
#desk .wk-card .hd button{flex:none;min-height:44px;white-space:nowrap}
#desk .wk-card .wk-status{gap:0;margin:0 0 9px}
#desk .wk-card .wk-status .tag{max-width:100%;white-space:normal;margin:0 7px 7px 0}
#desk .wk-card .wk-actions{display:grid;grid-template-columns:1.2fr 1fr 1fr;gap:9px;margin-top:12px}
#desk .wk-card .wk-actions button{min-width:0;min-height:48px;padding:10px 8px;gap:0;line-height:1.45}
#desk .wk-card .wk-actions svg,#desk .wk-card .wk-footer svg{width:17px;height:17px;margin-right:6px}
#desk .wk-card .wk-footer{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));align-items:stretch;gap:9px;margin-top:17px;padding-top:12px;border-top:1px solid var(--line)}
#desk .wk-card .wk-footer.single{grid-template-columns:minmax(0,1fr)}
#desk .wk-card .wk-footer button{min-width:0;min-height:44px;font-size:12px;line-height:1.45;padding:9px 6px;gap:0}
#desk .wk-card .wk-off{color:var(--mut);background:transparent;border:1px solid transparent;font-weight:500}
#desk .wk-card .wk-help{display:block;margin-top:12px;line-height:1.75}
@container(max-width:800px){
 #desk .wk-card .wk-actions{grid-template-columns:repeat(2,minmax(0,1fr))}
 #desk .wk-card .wk-actions .primary{grid-column:1/-1}
}
@media(max-width:800px){
 #desk .wk-card .wk-actions{grid-template-columns:repeat(2,minmax(0,1fr))}
 #desk .wk-card .wk-actions .primary{grid-column:1/-1}
}
#desk.compact .wk-card .wk-actions{grid-template-columns:repeat(2,minmax(0,1fr))}
#desk.compact .wk-card .wk-actions .primary{grid-column:1/-1}
#modal .wk-books{margin:12px 0;max-height:38dvh;overflow:auto;overscroll-behavior:contain;border:1px solid var(--line);border-radius:12px;background:#fffaf0}
#modal .wk-books>div{padding:3px 12px;border-bottom:1px solid var(--line)}
#modal .wk-books>div:last-child{border-bottom:0}
#modal label.wk-check{display:flex;align-items:center;gap:8px;min-height:44px;margin:0;cursor:pointer}
#modal .wk-check input{flex:none;margin:0}
#modal .wk-books label+label{font-weight:400;font-size:13px;color:var(--mut);padding-left:16px}
#modal .wk-summary{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));align-items:stretch;border:1px solid var(--line);border-radius:12px;background:#fffaf0;margin:14px 0}
#modal .wk-summary div{font-size:12px;text-align:center;color:var(--mut);padding:10px 2px}
#modal .wk-summary b{font-size:21px;display:block;font-variant-numeric:tabular-nums;color:#3d3220}
#modal .wk-select{display:grid;grid-template-columns:1fr 1fr;gap:10px}
#modal .wk-select select{min-width:0}
#modal form[id^=wk-] .row{margin-top:14px}
#modal form[id^=wk-] input[type=text]{width:100%;min-width:0;min-height:44px}
#modal .note{white-space:pre-line}
`;
const paths=[
'M3 6L20 2l1 4L4 10z M4 10h17v11H4z M7 5l4 3m3-4 4 3 M4 14h17 M9 10l-3 4m10-4-3 4',
'M16 20v-2a6 5 0 0 0-12 0v2m6-16a3.5 3.5 0 1 0 .01 7A3.5 3.5 0 0 0 10 4m6 1q6 3 0 6m2 3q4 1 3 6',
'M3 4q5-2 9 1 4-3 9-1v15q-5-2-9 1-4-3-9-1zM12 5v15',
'M12 2a10 10 0 1 1-.01 0M2 12h20M12 2q-9 10 0 20 9-10 0-20',
'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3m-4 4v3',
'M3 21l5-1L21 7l-4-4L4 16zM14 6l4 4M3 21l6-6',
'M3 6h8m4 0h6M3 18h3m4 0h11M3 12h12m4 0h2M11 4v4m4 2v4M6 16v4',
'M6 3h12v18H6zM9 8h6M9 12h6M9 16h4',
'M9 6l6 6-6 6','M5 5l14 14M5 19L19 5','M3 4h18v13H3zM12 17v4m-4 0h8','M6 2h12v20H6zM11 19h2','M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z','M2 12h5l3-8 4 16 3-8h5','M12 22S4 14 4 9a8 8 0 1 1 16 0q0 5-8 13M12 6a3 3 0 1 0 .01 6A3 3 0 0 0 12 6','M12 2a10 10 0 1 1-.01 0M12 6v6l4 2','M4 12l5 5L20 6','M20 10a8 8 0 1 0 0 5M20 4v6h-6','M3 4h18v13H9l-6 4z','M12 2v20M2 12h20','M3 12h18m-7-7 7 7-7 7','M6 4h12v16H6zM10 8h4m-4 4h4']
export const I=(i,c='')=>'<svg aria-hidden="true" class="'+c+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[i]+'"/></svg>'
