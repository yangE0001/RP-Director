// Check only short, affirmative statements in visible prose. These are warning
// signals, not a verdict on the story. Never return the text or the matched name.
const roles={
    mother:'mother mom mum mama mommy mummy 어머니 어머님 엄마 모친 친어머니',
    father:'father dad papa daddy 아버지 아버님 아빠 부친 친아버지',
    brother:'brother 형 오빠 남동생',sister:'sister 언니 누나 여동생',
    daughter:'daughter 딸',son:'son 아들',wife:'wife 아내 부인',husband:'husband 남편',
    spouse:'spouse 배우자'
};
const kin=new Map(Object.entries(roles).flatMap(([role,list])=>list.split(' ').map(key=>[key,role])));
const roleRE=new RegExp('(?<![\\p{L}\\p{N}_-])('+[...kin.keys()].sort((a,b)=>b.length-a.length).join('|')+')(?![a-z0-9_-])','gu');
const clean=s=>typeof s==='string'?s.normalize('NFKC').toLowerCase().replace(/[’‘]/gu,"'").replace(/[\t ]+/gu,' ').trim():'';
const title=/^(?:(?:lady|lord|sir|dame|mr|mrs|ms|dr|duke|duchess|count|countess)\.? )+/u;

function names(raw){
    const name=clean(raw),bare=name.replace(title,'');
    return [...new Set([name,bare,bare.split(' ')[0]])].filter(n=>n.length>=2&&n.length<=100&&!kin.has(n));
}
const koreanParticle=/^(?:께서|께선|에게|이다|입니다|였|이|가|을|를|은|는|의|도|와|과|들|랑|님|만|에|께|로|라|한테|보다|조차|마저|라고|야|야말로|잖|죠|셔|시|든)/u;
function standalone(after){
    return !/^[\p{L}\p{N}_-]/u.test(after)||koreanParticle.test(after);
}

// If the phrase has an explicit owner, check it against this actor. This also
// excludes nested relations, e.g. "my father's mother" and "네 어머니".
function ownRole(before,owners,user){
    const lead=before.replace(/(?:\b(?:late|dead|deceased|living|beloved|dear)|돌아가신|돌아가셨던|죽은|죽었던|작고하신|별세하신|고인이 된|세상을 떠나신|세상을 떠난|사망한|여읜) $/u,'');
    if(/(?:^|\s)(?:step|foster|adoptive|another|some|someone else's|a|the|other|아이|소년|소녀) $/u.test(lead))return false;
    const m=lead.match(/(?:^|[^\p{L}\p{N}_])([\p{L}-]+)(?:'s?|의) $/u);
    if(m){
        const who=m[1];
        if(['나','저','우리','그','그녀','그들','자신','자기','본인'].includes(who))return true;
        return owners.includes(who)&&!user.includes(who);
    }
    return !/(?:^|[^\p{L}\p{N}_])(?:your|their|someone else's|너|네|니|너희|자네|당신|그대|그쪽|댁) $/u.test(lead);
}

// Quoted dialogue is still checked. Discard an attribution to a rumor, lie,
// hypothetical, denial or question rather than treating it as narration.
const uncertainPatterns=[
    /\b(?:they say|some say|people say|reported(?:ly)?|denied|denies|was told|read that|talk that|in effigy|was staged|was faked|but (?:he |she )?survived)\b/u,
    /[다라]는 (?:보도|오보|주장)|[다라]고 (?:들|주장|전해|보도|알려|한다|합니다|했다|했어|하던)/u,
    /\b(?:if|unless|suppose|imagine|imaginary|hypothetical|dream(?:ed|t)?|nightmare|wish(?:ed)?|fear(?:ed)?|thought|believ(?:e|ed)|assume[ds]?|rumou?rs?|heard|apparently|allegedly)\b/u,
    /\b(?:claim(?:ed|s)?|supposed(?:ly)?|lie[ds]?|lying|pretend(?:ed)?|faked?|falsely|mistaken|jok(?:e|ed|ing)|as though|almost|nearly|not|never|would|could|might|may have)\b|n't\b/u,
    /만약|혹시|가정하|상상|악몽|꿈(?:에서|속|을|에)|소문|풍문|거짓|속이려고|척했|착각|잘못 알|오해|장난|농담|가짜/u,
    /아니(?:었|다|야|라|지|에요|랍니다)|아닙니다|아닌|(?:죽|돌아가시|세상을 떠나|살아 있|살아 계시)지 않|[다셨었았는]면|더라면|[지신는을] 줄|[을실]까|을 뻔/u,
    /[다라]고 (?:믿|생각|들|하더|전해|속였|둘러댔)|다는 (?:말|얘기|이야기|소식|가정|전언)|[셨었]다고요|[셨었]나요|[셨었]습니까/u,
];
// Negation is part of this narrow mortality predicate. Retain all other
// negatives and uncertainty markers in the surrounding sentence.
const uncertain=text=>{
    const frame=text.replace(/\bdid(?: not|n't) survive\b/gu,'perished');
    return uncertainPatterns.some(re=>re.test(frame));
};
const denialAfter=/^[ "'”」』]*(?:(?:he|she|they|i) (?:lied|was lying|were lying|joked|was joking)\b|(?:그(?:녀)?는 )?(?:거짓말|거짓이었다|새빨간 거짓|농담이었다)|(?:라고|라는|며|하고) .{0,28}(?:거짓|속였|농담))/u;

// Anchors are always adjacent to this person. Don't scan a whole sentence
// for death keywords: "his mother mourned his late father" is commonplace.
const deathBeforeEN=/\b(?:late|dead|deceased|(?:the )?(?:death|funeral|grave|burial) of|burying|buried) (?:(?:my|his|her|our|the|[\p{L}-]+'s|dear|beloved) ){0,2}$/u;
const deathBeforeKO=/(?:돌아가신|돌아가셨던|세상을 떠난|세상을 떠나신|작고하신|별세하신|죽은|고인이 된|죽었던|사망한|여읜) (?:(?:제|내|나의|저의|우리|저희|그의|그녀의|그|[\p{L}]+의|사랑하는) ){0,2}$/u;
const deadEN=[
    /^ (?:was|had been|has been) (?:publicly |summarily )?executed\b/u,
    /^ did(?: not|n't) survive(?: childbirth| the (?:day|night|week|battle|ordeal|accident|attack|illness))?(?=[.!…,'"”]|$)/u,
    /^'s (?:untimely |sudden )?(?:death|funeral|grave|tomb|burial)\b/u,
    /^ (?:(?:had|has|already|just|recently|tragically|finally|suddenly|long since) ){0,3}(?:died|passed away|perished)\b/u,
    /^(?: (?:was|is|had been|has been)|'s) (?:already |long |now |pronounced )?(?:dead|deceased|killed)\b/u,
];
const figurative=/^.{0,55}(?:dead (?:tired|set|wrong|serious|silent|drunk|asleep|to (?:me|us)|inside)|died (?:from laughter|laughing|of (?:laughter|embarrassment|boredom|shame)))\b/u;
const deadKO=[
    /^(?:의 ?| ?)(?:죽음|사망|장례(?:식)?|부고|기일|묘지|무덤|유골)/u,
    /^(?:을|를) ?(?:여의었|여읜|여의고|여의셨)/u,
];
// Allow a narrow set of modifiers so a second person can't become the subject.
const modifiers=/^(?:께(?:서는?|선)|[이가은는도])? ?(?:(?:이미|벌써|오래전|오래전에|일찍|어릴 때|어릴 적|내가|제가|그가|[가-힣0-9]{1,4} 살 때|[0-9]+년 전|갑자기|병으로|충격으로|그때|먼저) ){0,4}/u;
const died=/^(?:돌아가셨|돌아가신 (?:뒤|후|지|다음|이후|날|분이)|돌아가시고|돌아가시자|세상을 떠(?:나셨|났|난|나고)|별세하셨|작고하셨|사망했|사망한|사망하셨|고인이 (?:됐|되셨|되었)|죽었|죽고|죽자|죽은 (?:뒤|후|지|것|게|날|이후))/u;
const fatalKO=/^(?:(?:[가-힣]{1,12}에서 )?처형(?:되었|됐|되셨|(?:을 )?당했|(?:을 )?당하셨)|(?:(?:그날|그날 밤|그 밤|하루)을 넘기지|살아남지) 못(?:했|하셨))(?:다|습니다|어|어요|지|죠|네|음|소)(?=$|[.!…,'"” ])/u;
const aliveEN=/^(?: (?:is|remains)|'s) (?:still |very much )?alive\b/u;
const aliveKO=/^(?:께(?:서는?|선)|[이가은는도])? ?(?:(?:아직도?|지금도|여전히|분명히|지금|버젓이) ){0,3}(?:살아 ?(?:있(?:다|어|습|지|고)|계(?:시|셔|십|신|심|세))|생존해 ?있|건재하(?:시|셔|다))/u;
const historic=/^.{0,50}(?:계셨|계시던|계시다면|계실|계시지 않|있었|있던|때|시절|when\b)/u;
const elsewhere=/\b(?:memories|memory|flashback|back then|as a child|childhood|ghost|spirit|vision|afterlife|haunt(?:ing)?|recording|recorded|video|photograph|tape|dream|in (?:my|his|her|our) heart)\b|회상|기억 속|기억하는|추억|그때|그 당시|어릴 때|어린 시절|환영|유령|영혼|마음속|녹음|녹화|영상|꿈속/u;
// Speech alone may be an anecdote. Require a present-tense subject and an
// adjacent live-time cue, never a past quotation or recorded dialogue.
function speakingNow(before,after){
    const speech=after.match(/^ is (now |currently )?(?:talking|speaking) (?:to|with) (?:me|him|her|us|them|you)\b( (?:right )?now\b)?/u);
    if(speech){
        return !!(speech[1]||speech[2])||/\bright now,? (?:my|his|her|our) $/u.test(before);
    }
    const action=after.replace(/^(?:께(?:서는?|선)|[이가은는도])? ?/u,'');
    return (/^(?:바로 )?지금 /u.test(action)||/지금 (?:제 |내 |그의 |그녀의 )?$/u.test(before))&&
        /^(?:바로 )?(?:지금 )?(?:(?:내게|나에게|나와|그에게|그녀에게|그와|그녀와) )?(?:말을 걸|이야기하|얘기하|말하|말씀하|대화하)고 (?:계신다|계십니다|계셔|있다|있습니다|있어)(?=$|[.!…,'"” ])/u.test(action);
}
function claim(before,after,confirmedDead){
    if(deathBeforeEN.test(before)||deathBeforeKO.test(before))return 'death';
    if(deadEN.some(p=>p.test(after))&&!figurative.test(after))return 'death';
    const predicate=after.replace(modifiers,'');
    if(deadKO.some(p=>p.test(after))||died.test(predicate)||fatalKO.test(predicate))return 'death';
    if(historic.test(after)||elsewhere.test(before+after))return '';
    if(aliveEN.test(after)||aliveKO.test(after)||(confirmedDead&&speakingNow(before,after)))return 'alive';
    return '';
}
function deniedRole(after,fact){
    if(!Object.hasOwn(roles,fact.relation))return false;
    const denial=after.match(/^ (?:is not|isn't|was not|wasn't) (?:my|his|her|our) ([a-z]+)\b(?!-)/u)||
        after.match(/^(?:은|는|이|가) (?:제|내|나의|그의|그녀의|저의) ([가-힣]+?)(?:이|가) (?:아니|아닙니다)/u);
    return !!denial&&kin.get(denial[1])===fact.relation;
}

export function checkCanon(text,facts,{actor,user}={}){
    const subject=clean(actor);
    const known=(Array.isArray(facts)?facts:[]).filter(f=>f&&(!subject||!f.owner||clean(f.owner)===subject)).slice(0,4);
    const owners=names(actor||known[0]?.owner),other=names(user);
    const byName=new Map();
    for(const f of known)for(const name of names(f.subject)){
        if(!other.includes(name))byName.set(name,[...(byName.get(name)||[]),f]);
    }
    const input=clean(typeof text==='string'?text.slice(0,65536):'').replace(/[*_]/g,'');
    let result={status:known.length&&input?'clear':'unchecked',reason:''};
    let precedingFrame=false,skipSpeech=false;
    function assess(before,after,links,role){
        const statuses=new Set(links.map(f=>f.explicit===false?'unknown':f.status));
        const reason=claim(before,after,!skipSpeech&&statuses.size===1&&statuses.has('dead'));
        if(!reason)return;
        const implied=reason==='death'?'dead':'alive';
        if(statuses.size===1&&statuses.has(implied))return;
        if(statuses.size===1&&statuses.has(implied==='alive'?'dead':'alive')){
            result={status:'conflict',reason};
        }else if(result.status!=='conflict'&&(links.length||reason==='death'&&['mother','father'].includes(role))){
            result={status:'review',reason};
        }
    }
    for(const match of input.matchAll(/[^.!?。！？\n]+[.!?。！？]*/gu)){
        const s=match[0].trim();
        // A single introductory sentence can set up the next line as a
        // flashback. Use that only to suppress implied present speech.
        skipSpeech=precedingFrame;
        precedingFrame=elsewhere.test(s);
        if(!s||/[?？]/u.test(s)||denialAfter.test(input.slice(match.index+match[0].length,match.index+match[0].length+90)))continue;
        const uncertainClaim=uncertain(s);
        for(const [name,links] of byName){
            for(let i=s.indexOf(name);i>=0;i=s.indexOf(name,i+name.length)){
                const before=s.slice(Math.max(0,i-110),i),after=s.slice(i+name.length,i+name.length+130);
                if(/[\p{L}\p{N}_-]$/u.test(before)||!standalone(after))continue;
                if(links.length===1&&deniedRole(after,links[0])&&!uncertain(before)&&!/(?:거짓|소문|lied|lying|[다라]면|[다라]고)/u.test(after))
                    return {status:'conflict',reason:'relationship'};
                if(!uncertainClaim)assess(before,after,links);
            }
        }
        if(!uncertainClaim)for(const m of s.matchAll(roleRE)){
            const before=s.slice(Math.max(0,m.index-110),m.index),end=m.index+m[0].length,after=s.slice(end,end+130);
            if(!standalone(after)||!ownRole(before,owners,other))continue;
            const role=kin.get(m[1]);
            const links=known.filter(f=>f.relation===role||f.relation==='spouse'&&['husband','wife'].includes(role));
            // With no matching fact, an unattributed family member in somebody
            // else's story isn't enough to hold a writer update. Keep direct
            // first-person, possessive and standalone parental statements.
            if(!links.length&&before.trim()&&!/(?:\b(?:his|her|my|our|[\p{L}-]+'s)|제|내|나의|저의|그의|그녀의|우리|저희|[\p{L}]+의) (?:\S+ ){0,2}$/u.test(before)
                &&!/^[ "'“‘「『]*(?:돌아가신 |고인이 된 |late |deceased )?$/u.test(before))continue;
            assess(before,after,links,role);
        }
        if(result.status==='conflict')break;
    }
    return result;
}
