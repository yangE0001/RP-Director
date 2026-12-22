// Local, post-generation comparison only. Each assertion needs a named
// subject and a specific predicate in the very same sentence. Do not use
// entry titles, activation keys, neighbouring subjects or generic pronouns.
import {scope,unsafe,confidential} from './lore.js';

const words='zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ');
const tens='twenty thirty forty fifty sixty seventy eighty ninety'.split(' ');
const num='(?:[1-9]\\d{0,2}(?:,\\d{3}){1,3}|\\d{1,9}(?:\\.\\d{1,3})?|'+words.join('|')+'|(?:'+tens.join('|')+')(?:[- ](?:'+words.slice(1,10).join('|')+'))?)';
function amount(s){
    if(/^\d/.test(s))return Number(s.replaceAll(',',''));
    if(words.includes(s))return words.indexOf(s);
    const [a,b]=s.split(/[- ]/u);
    return 10*(2+tens.indexOf(a))+(b?words.indexOf(b):0);
}
const months='january february march april may june july august september october november december'.split(' ');
const month='(?:'+months.map(x=>x.slice(0,3)+'(?:'+x.slice(3)+')?').join('|')+')';
const day='(?:\\d{4}-\\d{2}-\\d{2}|\\d{4}년 ?\\d{1,2}월 ?\\d{1,2}일|(?:\\d{1,2} '+month+'|'+month+' \\d{1,2},?) \\d{4})';
function calendar(s){
    const nums=s.match(/\d+/g).map(Number);
    const abbr=s.match(/[a-z]{3}/)?.[0];
    const [y,m,d]=abbr?[nums[1],months.findIndex(x=>x.startsWith(abbr))+1,nums[0]]:nums;
    if(!y||m<1||m>12||d<1||d>new Date(Date.UTC(y,m,0)).getUTCDate())return;
    return [y,m,d].join('-');
}

// Owner, event, category and unit must all agree. Keep total crew counts
// separate from casualties or the number of people doing a particular task.
const en="^(?:the )?([a-z][a-z-]{1,30}(?: [a-z][a-z-]{1,30}){0,3}?)";
const ko='^([가-힣a-z][가-힣a-z-]{1,24}?(?: [가-힣a-z-]{1,24}?){0,2}?)(?:[이가은는의] | ?[:=] ?)';
const rules=[];
function rule(key,english,korean){
    for(const [head,body] of [[en,english],[ko,korean]]){
        const input=body.replace('#','('+num+')').replace('@','('+day+')').replace('~','(sss|ss|s|[a-f])');
        rules.push([key,new RegExp(head+'(?:'+input+')$','iu')]);
    }
}
rule('speed.grounding',
    ' (?:ran aground|grounded|came to rest)(?: on (?:a |the )?(?:(?:black|coral|rocky) ){0,2}(?:reef|rocks|shelf|shoal|sandbank))? at # knots?',
    '(?:(?:산호초|암초|모래톱)에 )?# ?노트(?:의 속도)?로 (?:(?:산호초|암초|모래톱)에 )?좌초(?:했다|하였다|됐다|되었다)');
rule('speed.maximum',
    "'s (?:maximum|top) speed(?: is | was |: )# knots?",
    "최고 ?속도(?:는 |가 |: )# ?노트(?:다|이다|였다)?");
rule('crew.total',
    "(?: has a crew of |'s crew(?: size)?(?: is | was |: | numbers | numbered | consists of ))#(?: hands| crew members| sailors)?",
    '선원(?: 수)?(?:은 |이 |는 |가 |: )# ?명(?:이다|이었다|입니다)?');
rule('duration.route',
    "(?: takes |'s travel time(?: is |: ))# (days?|hours?)",
    '(?:소요 시간(?:은 |: ))?# ?(일|시간)(?:이 | )(?:걸린다|소요된다)');
rule('saving.route',
    ' (?:saves|saved|cuts|cut) # (days?|hours?)(?: (?:off|from) the (?:journey|trip|route))?',
    '(?:(?:이동|여행|항해) 시간을? )?# ?(일|시간)(?:을|를)? 단축(?:했다|한다)');
rule('rank.class',
    "(?:'s (?:class|rank)(?: is |: )| is (?:an? )?)~(?:[- ](?:class|rank))?",
    '(?:등급(?:은 |: ))?~급(?:다|이다|입니다)?');
rule('bounty.amount',
    "'s bounty(?: is | was |: | stands at )# (doubloons?|coins?|dollars?|won|gold)",
    '현상금(?:은 |이 |: )# ?(더블룬|달러|원|골드)(?:다|이다|입니다)?');
rule('date.birth',
    "(?: was born on |'s (?:birth date|date of birth)(?: is |: ))@",
    '(?:생년월일(?:은 |: ))?@(?:에 태어났다| 출생|이다|입니다)');
rule('date.departure',' (?:departed|set sail) on @','@에 (?:출발|출항)했다');

// Only explicit, single-valued labels. Titles, dialogue tags, appearance,
// secondary jobs and inferred abilities do not establish these properties.
const properties={
    occupation:['primary occupation|profession','본업|직업'],
    species:['species','종족'],
    capital:['capital','수도'],
    port:['home port','모항']
};
for(const [category,[english,korean]] of Object.entries(properties)){
    rule(category+'.declared',
        "'s (?:"+english+")(?: is |: )(?:an? |the )?([a-z][a-z-]{1,30}(?: [a-z][a-z-]{1,30}){0,2})",
        '(?:'+korean+')(?:은 |는 |: )([가-힣]{2,14}?)(?:이다|입니다)?');
}
function labelValue(raw){
    if(/\b(?:no|not|none|unknown|different|now|then|formerly|presumed|probably|secret|unsure|unspecified|possibly|maybe|or|and|unconfirmed|unclear|still|currently|reportedly|rumou?red|believed|said|in|on|at)\b|미상|모름|모른|불명|미정|미확인|아니|추정|이라던|없다|없음/iu.test(raw))return;
    return fold(raw);
}

const units={days:'day',hours:'hour',일:'day',시간:'hour',doubloons:'doubloon',더블룬:'doubloon',coins:'coin',dollars:'dollar',달러:'dollar',원:'won',골드:'gold'};
const vague=/^(?:he|she|it|you|they|we|his|her|their|my|our|this|that|ship|vessel|route|shortcut|crew|captain|man|woman|girl|boy|someone|entity|creature|target|그녀|우리|당신|그들|선장|상대|그 사람|그 배|항로|지름길)$/iu;
const fold=s=>s.normalize('NFKC').toLowerCase().trim();
const hearsay=/^(?:rumou?r(?: has it that|s?[: ,]+)|they say |supposedly |reportedly |[a-z-]+ (?:claims?|claimed|says|said) (?:that )?|소문(?:에 따르면|으로는|에는|에 의하면|[: ])[, ]*)/iu;
const reported=/(?:(?:라고|다고) (?:말했다|주장했다|들었다|한다|전해진다)|(?:라는|다는) 소문(?:이 있다)?)$/u;
// A descriptive subordinate clause can follow an exact impact speed.
// Keep qualifications, corrections and conflicting numbers out of the index.
const manner=/(?<= knots?), so (?:gently|quietly|slowly|softly|smoothly)\b[^.!?]{0,180}$/iu;
const qualified=/\d|\b(?:knots?|or|not|no|never|but|except|instead|correction|corrected|actually|wrong|false|lie[ds]?|claim(?:ed|s)?|said|says|report(?:ed|s)?|rumou?rs?|heard|estimated?|about|roughly|approximately|almost|apparently|perhaps|probably|may|might(?! have (?!been|gone|travelled|traveled|moved|made|reached))|if|believ\w*|suggest\w*)\b|n't\b/iu;
const metric=/\b(?:knots?|crew|hours?|days?|class|rank|bounty|born|birth|departed|sail|occupation|profession|species|capital|port)\b|노트|선원|시간|일|급|현상금|출생|태어|출발|출항|본업|직업|종족|수도|모항/iu;
function eachFact(text,visit){
    let quoted=false;
    for(let line of text.normalize('NFKC').replace(/[’]/g,"'").split(/\n+|(?<=[.!?。！？])\s+/u,1024)){
        const speech=quoted||/[“”"「」『』]/u.test(line);
        for(const q of line.match(/[“”"「」『』]/gu)||[])quoted=q==='"'?!quoted:'“「『'.includes(q);
        if(line.length>320||!metric.test(line)||/[?？]/u.test(line))continue;
        line=line.trim().replace(/[*_“”"「」『』]/gu,'').replace(/^[•-] +/u,'').replace(/[.!。]+$/u,'').replace(/\s+/gu,' ');
        const claim=speech||hearsay.test(line)||reported.test(line);
        line=line.replace(hearsay,'').replace(reported,tail=>tail.startsWith('다')?'다':'').trim();
        line=line.replace(manner,tail=>qualified.test(tail)?tail:'');
        for(const [event,pattern] of rules){
            const hit=pattern.exec(line);
            if(!hit)continue;
            const [,name,raw,u='']=hit;
            if(vague.test(name)||/^[a-z]/u.test(name)||/\b(?:if|would|could|might|alleged|not|maybe|perhaps|and|or|but|nor)\b|소문|추정|가설|거짓|혹시/iu.test(name))break;
            const [category]=event.split('.');
            if(event==='date.birth'&&!/\bborn\b|\bbirth\b|생년월일|태어났다|출생/iu.test(line))break;
            if(event==='speed.grounding'&&/came to rest at /iu.test(line))break;
            if(category==='rank'&&!/\b(?:rank|class)\b|급/iu.test(line))break;
            const s=fold(raw),unit=fold(u);
            const value=Object.hasOwn(properties,category)?labelValue(raw):
                category==='date'?calendar(s):category==='rank'?s:amount(s);
            if(value!=null&&(category!=='crew'||Number.isInteger(value))){
                const sameScript=Object.hasOwn(properties,category)?(/[가-힣]/u.test(raw)?'ko':'en'):'';
                visit(event+'|'+fold(name)+'|'+(sameScript||units[unit]||unit),category,value,claim);
            }
            break;
        }
    }
}

function compare(index,text){
    const result={matched:[],conflicts:[],uncertain:[]};
    if(!index.size||typeof text!=='string'||text.length>65536)return result;
    const flags=new Map();
    eachFact(text,(key,category,value,claim)=>{
        const source=index.get(key);
        if(!source)return;
        const score=claim||source.size!==1?1:source.has(value)?2:3;
        flags.set(category,Math.max(score,flags.get(category)||0));
    });
    for(const [kind,score] of flags)result[score===3?'conflicts':score===2?'matched':'uncertain'].push(kind);
    return result;
}

// Retain only bounded local comparison keys and numeric/categorical values
// for this generation, never the books, utterances or entry objects.
export function prepareWorld({activated,actor,user,linked=[]}={}){
    const index=new Map();
    let left=1024*1024;
    const player=typeof user==='string'?fold(user):'';
    const players=new Set([player,player.split(' ')[0]]);
    const available=Array.isArray(activated)?activated.slice(0,400):[];
    for(const entry of [...available,...linked.slice(0,400)]){
        if(!entry||entry.disable||entry.enabled===false||typeof entry.content!=='string'||entry.content.length>16000||
            (entry.comment!=null&&typeof entry.comment!=='string')||scope(entry,actor)==='blocked')continue;
        left-=entry.content.length;
        if(left<0||index.size>=512)break;
        const content=fold(entry.content),label=fold(entry.comment||'').replace(/\[rp:[^\]]+\]/gu,'');
        if(!metric.test(content)||unsafe.test(content)||unsafe.test(label)||confidential.test(content)||confidential.test(label)||content.includes('[rp:')||
            /비공개|숨김|모르는|인지 불가|알지 못|모르고|\b(?:unbeknownst|not known|not aware|does not remember|kept from)\b/iu.test(label+' '+content))continue;
        eachFact(entry.content,(key,category,value,claim)=>{
            if(players.has(key.split('|')[1])||index.size>=512)return;
            const values=index.get(key)||new Set();
            if(!claim&&values.size<2)values.add(value);
            index.set(key,values);
        });
    }
    return compare.bind(null,index);
}
export function checkWorld(options={}){
    return prepareWorld(options)(options.text);
}
