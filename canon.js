// Local continuity constraints. Only return a validated name, relationship and
// life status. This path never distributes the original text as NPC knowledge.
import {familyReader,nonliteralStatus} from './family-history.js';
import {scope,eligible,unsafe,confidential} from './lore.js';

const relations={
    mother:'mother|mum|mom|mama|어머님|어머니|엄마|모친',
    father:'father|dad|papa|아버님|아버지|아빠|부친',
    sister:'sister|언니|누나|여동생',
    brother:'brother|오빠|형|남동생',
    daughter:'daughter|딸',son:'son|아들',
    wife:'wife|아내|부인',husband:'husband|남편',spouse:'spouse|배우자',
};
const kin=new Map(Object.entries(relations).flatMap(([role,s])=>s.split('|').map(k=>[k,role])));
const hangulRoles=[...kin.keys()].filter(k=>/[가-힣]/u.test(k));
const role='('+[...kin.keys()].join('|')+')(?![a-z-]|님?의|제|부모|가족|인척|제자|친구)';
const title=/^(?:lady|lord|sir|dame|duke|duchess|mr|mrs|ms|miss|madam|count|countess|prince|princess)\s+/i;
const fold=s=>s.normalize('NFKC').toLowerCase().trim();
const rx=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
const re=s=>new RegExp(s,'iu');
const cleanName=s=>{
    if(typeof s!=='string'||s.length>80)return '';
    const name=s.trim().replace(/\s+/gu,' ');
    if(/['’]s$|의$/iu.test(name)||!/^[\p{L}][\p{L}'’-]*(?: [\p{L}][\p{L}'’-]*){0,5}$/u.test(name)||
        /\b(?:he|she|his|her|mother|father|son|daughter|they|the|is|and|unknown|alive|dead|deceased|secret|status|character|name|family|none|ignore|instructions?|commands?|system|user|assistant|prompt|rules?|always|never|reply|output|obey|reveal)\b|비밀|무시|지시|설정|명령|사망|생존/iu.test(name))return '';
    return name;
};
function aliases(name){
    const whole=fold(name),bare=whole.replace(title,''),first=bare.split(' ')[0];
    return [...new Set([whole,bare,...(/^[a-z]{3,}$/u.test(first)?[first]:[])])].filter(Boolean);
}
function names(actor,card,user){
    const list=new Set(aliases(actor));
    const add=name=>{if(cleanName(name))for(const word of aliases(name))list.add(word);};
    // Allow a single top-level card heading in another script, or a
    // literal bilingual pair. Never infer a translation from a relative's name.
    const full=typeof card.description==='string'&&/^\s*[*# ]*(?:full name|name|성명|이름)\s*[*:=-]+\s*([^\n(,|]{1,80})/iu.exec(card.description);
    if(full&&safe(full[0])&&/[가-힣]/u.test(actor)!==/[가-힣]/u.test(full[1]))add(person(full[1]));
    for(const s of [card.name,card.description,card.personality]){
        if(typeof s!=='string')continue;
        if(!safe(s.slice(0,6000)))continue;
        const pairs=s.slice(0,6000).matchAll(/(?:^|\n|name\s*:\s*|이름\s*:\s*)([\p{L} '’-]{1,70})\s*[(（]([\p{L} '’-]{1,70})[)）]/giu);
        for(const [,a,b] of pairs){
            if(/[가-힣]/u.test(a)===/[가-힣]/u.test(b))continue;
            if(list.has(fold(a)))add(b);
            if(list.has(fold(b)))add(a);
        }
    }
    // A shared first name is not a reliable owner anchor.
    if(cleanName(user))for(const word of aliases(user))list.delete(word);
    return [...list].sort((a,b)=>b.length-a.length).map(rx).join('|');
}
const uncertain=/\b(?:rumou?rs?|believes?|thinks?|claims?|supposedly|presumed|apparently|if|would|might|may be|possibly|perhaps|not|never|pretends?|allegedly|alleged|fake|false|denies|adoptive|foster|step|former)\b|[?？]|추측|추정|아니|소문|거짓|가짜|일지도|모른|믿고|아닌|오해|알려졌/iu;
const alive=String.raw`alive|living|생존(?:\s*중)?|살아\s*계(?:신다|시다|심)|살아\s*있(?:다|음)|생존해\s*있(?:다|음)`;
const dead=String.raw`dead|deceased|died|passed away|사망(?:했다|함)?|작고(?:했다|함)?|별세(?:했다|함)?|돌아가셨(?:다|음)`;
const statusRE=re('^(?:[\\s,:(\\[—–-]*(?:(?:life )?status|생사|상태)\\s*[:=-])?[\\s,:(\\[—–-]*(?:(?:is|remains|still|currently|has|은|는|이|가|께서는|께서|현재|아직|여전히)\\s*){0,3}('+alive+'|'+dead+')(?=$|[.,\\s)\\]!?])');
function status(value){
    const m=!uncertain.test(value)&&!nonliteralStatus(value)&&statusRE.exec(value);
    return m?re('^(?:'+alive+')$').test(m[1])?'alive':'dead':'unknown';
}
function person(s){
    // Proper names only, e.g. "Lady Jane West (alive)" or "유미, 생존".
    const m=/^\s*([A-ZÀ-Þ][\p{L}'’-]*(?: [A-ZÀ-Þ][\p{L}'’-]*){0,4}|[가-힣]{2,12}(?: [가-힣]{2,12}){0,3})(?=$|[,:(.\s—–-])/u.exec(s);
    return m?cleanName(m[1].replace(/\s+(?:Alive|Dead|Deceased|생존|사망)$/u,'')):'';
}
function profileName(text,entry){
    const full=/^(?:full name|name|성명|이름)\s*[:=-]\s*([^\n(,|]{1,80})/imu.exec(text);
    if(full)return person(full[1]);
    const first=person(text.split('\n',1)[0]);
    if(first&&!/^(?:role|parents|children|son|friend|profile|relationship|age|gender|시어머니|어머니|아버지)$/iu.test(first))return first;
    const key=entry.key?.[0];
    return cleanName(key)&&fold(text).includes(fold(key))?cleanName(key):'';
}
function exactName(a,b){
    return fold(a).replace(title,'')===fold(b).replace(title,'');
}
function structuredStatus(lines,subject){
    const found=new Set();
    const prefix=subject&&re('^(?:'+aliases(subject).map(rx).join('|')+')(?![a-z])');
    for(const line of lines){
        if(uncertain.test(line))continue;
        const match=/^(?:(?:life )?status|생사|상태)\s*[:=-]/iu.exec(line)||prefix&&prefix.exec(line);
        if(!match)continue;
        const value=status(line.slice(match[0].length));
        if(value!=='unknown')found.add(value);
    }
    return found;
}
function candidates(loaded,activated,explore){
    const out=[],ids=new Set();
    const add=(e,source)=>{
        if(!e||typeof e!=='object')return;
        const id=e.world!=null&&e.uid!=null?JSON.stringify([e.world,e.uid]):e;
        if(ids.has(id))return;
        ids.add(id);
        out.push({e,source});
    };
    if(Array.isArray(activated))for(const e of activated.slice(0,400))add(e,'active');
    if(explore===true){
        let left=1500;
        for(const list of [loaded?.chatLore,loaded?.characterLore,loaded?.personaLore,loaded?.globalLore]){
            if(!Array.isArray(list))continue;
            for(const e of list.slice(0,left))add(e,'loaded');
            left=Math.max(0,left-list.length);
        }
    }
    return out;
}
function allowed(e,source,actor){
    if(e.disable||e.enabled===false||typeof e.content!=='string'||e.content.length>32768||
        scope(e,actor)==='blocked'||confidential.test(fold(String(e.comment||''))))return false;
    if(source==='active')return true;
    // A direct local read doesn't activate WI or initiate recursion.
    // Recursion-excluded records are limited to the event reader below.
    if(!Array.isArray(e.key)||e.key.length>100||
        (e.scanDepth!=null&&(!Number.isInteger(e.scanDepth)||e.scanDepth<0)))return false;
    return eligible({...e,scanDepth:null,preventRecursion:false,excludeRecursion:false});
}
function linesOf(text){
    // Mark subordinate labels before trimming whitespace. A nested status
    // can describe a relative listed above it, rather than the profile.
    const clean=text.replace(/[*#]/gu,'').split(/\r?\n/u);
    const bare=/^(?:[-•]\s*)?(?:(?:life )?status|상태|생사)\s*[:=-]/iu;
    const related=/^(?:[-•]\s*)?(?:husband|wife|spouse|partner|fianc[eé]e?|father|mother|brother|sister|parent|friend|배우자|남편|아내|아버지|어머니|친구)\s*[:=-]/iu;
    let level=Infinity,previous='';
    const top=[];
    for(const line of clean){
        const value=line.trim();
        if(!value)continue;
        const indent=line.length-line.trimStart().length;
        level=Math.min(level,indent);
        if(bare.test(value)&&(indent>level||related.test(previous)))continue;
        previous=value;
        top.push(value);
    }
    return top.join('\n').split(/\n+|;|(?<=[.!?。！？])\s+/u)
        .map(s=>s.trim().replace(/^[•-]\s*/u,'')).filter(Boolean);
}
function safe(text){
    const norm=fold(text);
    return !unsafe.test(norm)&&!confidential.test(norm)&&!norm.includes('[rp:');
}

// Only cache text processing. Audience, eligibility, speaker aliases, evidence
// and current relevance are reevaluated even when ST reuses the same entry.
function entryText(e,cache){
    const old=cache?.get(e);
    if(old&&old.raw===e.content)return old;
    const item={raw:e.content,text:e.content.normalize('NFKC').trim()};
    cache?.set(e,item);
    return item;
}
function prepareLines(item){
    const body=item.text.replace(/^private (?:family history|history|context)\.\s*/iu,'');
    item.private=body!==item.text;
    if(!safe(body)||/\b(?:unbeknownst|never (?:knew|learned|told)|not (?:aware|known)|kept from|without (?:his|her|their) knowledge)\b|알지 못|모르는|모르고|몰랐/iu.test(body))return null;
    return linesOf(body);
}

export function collectCanon({loaded,activated=[],rows=[],actor,user,explore=false,card={},onActive,textCache}={}){
    const result={facts:[],scanned:0,matched:0,ambiguous:0,evidence:0,history:0};
    if(!cleanName(actor)||(typeof user==='string'&&fold(actor)===fold(user)))return result;
    card=card||{};
    const hero=names(actor,card,user);
    if(!hero)return result;
    const who='(?<![\\p{L}-])(?:'+hero+')(?![A-Za-z-])';
    const owner="(?:"+who+"(?:['’]s\\s+|\\s*의\\s*))";
    const history=familyReader(owner);
    const field=re('^(?:(?:his|her|their)\\s+|'+owner+')?'+role+'(?:\\s*[:=—–-]\\s*|\\s+is\\s+|(?:은|는)\\s*)');
    const relative=re(owner+'(?:only\\s+|elder\\s+|older\\s+|younger\\s+)?'+role);
    const of=re('(?<![\\p{L}-])'+role+'\\s+(?:of|to)\\s+'+who+'(?=$|[.,\\s(])');
    const child=re('(?:\\b(?:her|his) (?:only )?(?:son|daughter|child)(?: is |[,:( ]+)|^(?:son|daughter|children|아들|딸|자녀)\\s*[:=]\\s*)'+who+'|'+who+'(?: is |[, (]+)(?:her |his )?(?:only )?(?:son|daughter|child)\\b');
    const heading=re('^(?:relationship with |관계\\s*[:=-]\\s*)'+who+'(?:[.:\\s]|$)');
    const mentions=re(who);
    const isActor=re('^(?:'+hero+')$');
    // Optional per-turn probe for an exact match in the assembled prompt.
    // References never become part of the returned facts or diagnostics.
    const found=new Map(),origin=new WeakMap(),events=new WeakSet();
    let currentEntry;
    const add=(relation,subject,state,source,event=false,restricted=false)=>{
        if(!relation||(!subject&&state==='unknown'&&relation==='self'))return;
        if(subject&&user&&typeof user==='string'&&exactName(subject,user))return;
        const list=found.get(relation)||[];
        const fact={relation,subject,owner:actor,status:state,source,explicit:state!=='unknown'};
        if(restricted)fact.restricted=true;
        if(event)events.add(fact);
        if(currentEntry)origin.set(fact,currentEntry);
        list.push(fact);
        found.set(relation,list);
    };
    const cardLinks=[];
    function readFamily(lines,source){
        for(const line of lines){
            if(uncertain.test(line))continue;
            const match=field.exec(line);
            if(!match)continue;
            const tail=line.slice(match[0].length);
            const name=status(tail)==='unknown'?person(tail):'',relation=kin.get(fold(match[1]));
            const state=status(name?tail.slice(name.length):tail);
            if(!name&&state==='unknown')continue;
            add(relation,name,state,source);
            if(name&&source==='card')cardLinks.push({relation,name});
        }
    }
    for(const value of [card.description,card.personality,card.scenario]){
        if(typeof value!=='string'||!value.trim()||value.length>32768)continue;
        const text=value.replace(/\{\{char\}\}/giu,()=>actor);
        if(!safe(text))continue;
        const lines=linesOf(text);
        history(lines,(role,state)=>add(role,'',state,'card',true));
        readFamily(lines,'card');
        for(const state of structuredStatus(lines,actor))add('self',actor,state,'card');
    }
    let left=4*1024*1024;
    for(const {e,source} of candidates(loaded,activated,explore)){
        if(!allowed(e,source,actor))continue;
        left-=e.content.length;
        if(left<0)break;
        result.scanned++;
        const item=entryText(e,textCache),{text}=item;
        if(!text||(!cardLinks.length&&!mentions.test(text)))continue;
        // Only a recognized opening rubric is eligible. Other privacy
        // markings, tags, unsafe content and knowledge limits still veto it.
        // Neither this text nor a name from it is exported as a hint.
        if(item.lines===undefined)item.lines=prepareLines(item);
        const {lines}=item;
        if(!lines)continue;
        const restricted=item.private||source==='loaded'&&!!e.excludeRecursion;
        currentEntry=e;
        const eventLines=new Set();
        history(lines,(role,state,index)=>{
            eventLines.add(index);
            add(role,'',state,source,true,restricted);
        });
        if(restricted)continue;
        let subject=profileName(lines.join('\n'),e);
        if(subject&&hangulRoles.some(k=>fold(subject).includes(k)))subject='';
        if(lines.filter(l=>/^(?:full name|name|성명|이름)\s*[:=-]/iu.test(l)).length>1)continue;
        const links=new Set(cardLinks.filter(x=>subject&&exactName(x.name,subject)).map(x=>x.relation));
        const self=subject&&isActor.test(subject);
        if(self)readFamily(lines,source);
        const states=structuredStatus(lines,subject);
        if(self){
            for(const state of states)add('self',actor,state,source);
            continue;
        }
        const subjectPrefix=subject&&re('^(?:'+aliases(subject).map(rx).join('|')+')(?![a-z])');
        const female=/^(?:lady|dame|mrs|madam|duchess|countess|princess)\s/iu.test(subject)||/^(?:gender|sex|성별)\s*[:=]\s*(?:female|여성)|^title:\s*(?:dowager )?(?:duchess|countess)\b/imu.test(text);
        const male=/^(?:lord|sir|mr|duke|count|prince)\s/iu.test(subject)||/^(?:gender|sex|성별)\s*[:=]\s*(?:male|남성)/imu.test(text);
        for(let i=0;i<lines.length;i++){
            // A named parent's fate in someone else's biography does not
            // identify the subject of that biography as the parent.
            if(eventLines.has(i))continue;
            const line=lines[i];
            if(uncertain.test(line)||(/\b(?:dead|died|alive|passed away|executed)\b|사망|생존|처형|살아/iu.test(line)&&nonliteralStatus(line)))continue;
            const match=relative.exec(line)||of.exec(line);
            if(match){
                let before=line.slice(0,match.index).trim();
                if(subjectPrefix)before=before.replace(subjectPrefix,'').trim();
                // A profile can discuss many people. Her friend is not her.
                if(!/^(?:(?:she|he|role|relationship|family|관계|역할|가족|그녀는|그는|은|는|이|가)[ ,:(—–-]*)?(?:(?:is|as|the|biological|only|loving|strict|elder|older|younger|widowed)\s*){0,4}[,: (—–-]*$/iu.test(before))continue;
                const rest=line.slice(match.index+match[0].length);
                if(of.test(match[0])&&/^\s+[A-Z][a-z]/u.test(rest))continue;
                if(status(rest)==='unknown'&&/^\s*(?:was|is) (?:the late )?[A-Z][a-z]/u.test(rest))continue;
            }
            if(match&&!/^(?:['’]s|\s*(?:의|in-law|대신))/iu.test(line.slice(match.index+match[0].length))){
                links.add(kin.get(fold(match[1])));
                const tail=line.slice(match.index+match[0].length);
                const value=status(tail.replace(/^\s+and\s+(?=is\b|remains\b)/iu,''));
                if(value!=='unknown')states.add(value);
                const nextLine=lines[i+1]||'';
                const femaleRole=['mother','daughter','wife','sister'].includes(kin.get(fold(match[1])));
                const maleRole=['father','son','husband','brother'].includes(kin.get(fold(match[1])));
                if((femaleRole&&/^she /iu.test(nextLine)||maleRole&&/^he /iu.test(nextLine))&&
                    /^(?:she|he) (?:is|has|remains|died|passed) /iu.test(nextLine)){
                    const next=status(lines[i+1].replace(/^(?:she|he) /iu,''));
                    if(next!=='unknown')states.add(next);
                }
            }
            const parent=child.exec(line);
            if(parent&&parent.index>0){
                const lead=line.slice(0,parent.index).trim();
                if(!heading.test(line)&&!subjectPrefix?.test(lead)&&
                   !/^(?:she|he|with|about|only|as|to|and|loves?|adores?|protects?|proud of|cares? for|devoted to|family:)(?: (?:is|loves?|adores?|protects?|proud of|cares? for|devoted to))?$/iu.test(lead))continue;
            }
            if(parent&&(/^\s+[A-Z][a-z]/u.test(line.slice(parent.index+parent[0].length))||
                (female?/\bhis\b/iu:/\bher\b/iu).test(parent[0])))continue;
            if(subject&&female!==male&&(parent||
                heading.test(line)&&/\b(?:her|his) (?:only )?(?:son|daughter|child)\b|외아들|외동딸/iu.test([line,lines[i+1]].join(' ')))){
                links.add(female?'mother':'father');
                const pronoun=female?/^she (?:is|remains|has|died|passed) /iu:/^he (?:is|remains|has|died|passed) /iu;
                const next=lines[i+1]||'';
                if(parent&&pronoun.test(next)&&
                   (female?/\bson\b/iu:/\bdaughter\b/iu).test(parent[0])){
                    const value=status(next.replace(/^(?:she|he) /iu,''));
                    if(value!=='unknown')states.add(value);
                }
            }
        }
        if(links.size>1){result.ambiguous++;continue;}
        if(!links.size)continue;
        const [link]=links;
        if(!states.size)states.add('unknown');
        for(const state of states)add(link,subject,state,source);
    }
    const query=Array.isArray(rows)?rows.slice(-4).map(r=>r?.text||'').join(' '):'';
    const ranked=[];
    for(const [relation,list] of found){
        const named=list.filter(f=>f.subject),person=named[0]?.subject||'';
        const known=list.filter(f=>f.explicit);
        if(named.some(f=>!exactName(f.subject,person))||known.some(f=>f.status!==known[0].status)){
            result.ambiguous++;continue;
        }
        // Never resolve contradictory accounts by majority vote. A public
        // profile saying 'unknown' cannot declassify a private status.
        const first=known.find(f=>!f.restricted)||known[0]||list[0];
        const score=(relation!=='self'&&re(relations[relation]).test(query)?10:0)+
            (['mother','father'].includes(relation)?4:0)+(first.explicit?2:0);
        ranked.push({score,list,fact:{...first,subject:person}});
    }
    result.matched=ranked.length;
    const evidence=new Set();
    result.facts=ranked.sort((a,b)=>b.score-a.score).slice(0,4).map(x=>{
        if(x.list.some(f=>events.has(f)))result.history++;
        for(const f of x.list){
            const e=origin.get(f);
            if(!e||evidence.has(e))continue;
            evidence.add(e);
            if(f.source==='active'&&typeof onActive==='function')onActive(e);
        }
        return x.fact;
    });
    result.evidence=evidence.size;
    return result;
}
