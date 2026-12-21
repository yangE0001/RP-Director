// Narrative history is not a person profile. A matching clause must name the
// owner and a parent. Only a role and a status leave this reader.
const parent='(father|mother|아버지|아버님|부친|어머니|어머님|모친)(?![a-z-])';
const nextParent=new RegExp('^(?:His |Her |Their |그의 |그녀의 )'+parent,'iu');
const relation=k=>/^(?:mother|어머|모친)/iu.test(k)?'mother':'father';
const contextual=/^(?:(?:when|during|before|after|on|at|in) [^,]{1,110},|(?:after|before|upon|since)|[^,]{1,60}(?:당시|때|에서|날),?)$/iu;
const indirect=/\b(?:in effigy|or so|report(?:ed|ing)|said|told|according to|they say|survived|but|only in|in (?:a |the )?(?:dream|play|novel|legend)|without help|in (?:his|her|their) (?:heart|memories))\b/iu;
const uncertain=[
    /[?？“”"]|\b(?:rumou?rs?|report(?:s|edly)?|believ(?:e|ed|es)|claim(?:s|ed)?|pretend(?:s|ed)?|thought|supposed(?:ly)?|apparent(?:ly)?|alleged(?:ly)?|presumed|possibly|perhaps|if|unless|might|may|would|could|should|almost|nearly|never|not|no|heard|dream(?:s|ed)?|suspect(?:ed)?|staged|false|fake[ds]?|hoax|lied?|lies|denied|unconfirmed|disputed|imagined|figuratively)\b|n['’]t\b/iu,
    /추정|추측|가정|소문|거짓|가짜|오해|미확인|만약|아니|아닌|믿었|줄 알|다고|다는|듯했|알려졌|더라면|않았|뻔했|악몽/u,
];
const deadEN=/^(?: (?:was|had been|has been) (?:publicly |summarily )?(?:executed|killed|hanged|beheaded|put to death|dead|deceased)| (?:died|perished|passed away|had died|has died|has passed away|had passed away|did not survive|is dead|is deceased)|['’]s (?:death|passing|funeral))\b/iu;
const deadKO=/^(?:께서는?|[이가은는])?\s*(?:[가-힣]{1,14}에서\s+)?(?:처형(?:되었|됐|당했)|사망했|돌아가셨|세상을 떠났|숨졌|목숨을 잃었|별세했|살아남지 못했)(?:다|습니다|음)(?:[.。!]|$)/u;
const alive=/^ (?:is|remains) (?:still )?alive\b|^(?:께서는?|[이가은는])?\s*(?:아직\s*)?살아\s*(?:계신다|있다|계시다|계십니다|있습니다)(?:[.。!]|$)/iu;
const figurative=/\b(?:dead (?:tired|set|wrong|silent|serious|to|asleep|drunk|inside)|died (?:of (?:laughter|embarrassment|shame)|laughing)|passing (?:remark|glance|interest|thought|by|through|the)|survive (?:unscathed|intact|unchanged|without))\b/iu;
// Bind a second parent only in adjacent sentences with no intervening
// named person, quote, subject switch, heading or chain of pronouns.
const closeEvent=/^ (?:(?:was|had been|has been) (?:publicly |summarily )?(?:executed|killed|hanged|beheaded|put to death)|died|perished|passed away)(?: (?:on|in|at) (?:the |a )?[a-z-]+(?: [a-z-]+)?)?[.!]?$/u;

// Apply these exclusions to the profile reader too. Otherwise a rejected
// narrative such as "died laughing" could still be read as a status field.
export function nonliteralStatus(text){
    return figurative.test(text)||indirect.test(text)||
        /\b(?:alive (?:and well )?in (?:a |the |our |her |his |my |their )?(?:dream|memory|heart|memories|story)|back then|as a child)\b|기억 속|마음속|꿈속/iu.test(text);
}

function predicate(line,tail,late){
    const claim=line.replace(/\bdid(?: not|n['’]t) survive\b/iu,'died');
    if(line.length>600||uncertain.some(rx=>rx.test(claim))||nonliteralStatus(line))return;
    if(late&&!/^[-'’의]/u.test(tail))return 'dead';
    if(deadEN.test(tail.replace(/^ didn['’]t survive\b/iu,' did not survive'))||deadKO.test(tail))return 'dead';
    if(alive.test(tail))return 'alive';
}

export function familyReader(owner){
    const named=new RegExp(owner+'(?:(late|deceased|고인이 된|돌아가신)\\s+)?'+parent,'iu');
    return (lines,accept)=>{
        for(let i=0;i<lines.length;i++){
            const line=lines[i];
            if(line.length>600)continue;
            const m=named.exec(line);
            if(!m)continue;
            const prefix=line.slice(0,m.index).trim();
            if(prefix&&!contextual.test(prefix))continue;
            const tail=line.slice(m.index+m[0].length);
            const role=relation(m[2]),state=predicate(line,tail,m[1]);
            if(!state)continue;
            accept(role,state,i);
            if(!closeEvent.test(tail))continue;
            const next=lines[i+1]||'',other=nextParent.exec(next);
            if(!other||role===relation(other[1]))continue;
            const second=predicate(next,next.slice(other[0].length));
            if(second)accept(relation(other[1]),second,i+1);
        }
    };
}
