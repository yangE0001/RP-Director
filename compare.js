import {compose,scene} from './director.js';

const examples={
    pay:['선원','선장','사흘치 임금 중 이틀치만 받은 선원이다. 출항이 임박했고 회계사는 옆에서 장부를 정리한다.','나는 눈을 가늘게 뜨고 선장을 바라봤다. “하루치가 모자랍니다.”','나는 다시 눈을 가늘게 뜨고 선장의 얼굴을 살폈다. “하루치가 비는데요.”'],
    daily:['서진','친구','약속 시간에 두 번 늦어 친구에게 미안하다. 다음 주에도 함께 아침 수업에 가기로 했다.','“다음부턴 안 늦을게.” 서진이 식어 버린 커피를 내려놓았다.','“그 말 지난주에도 했잖아.”'],
    choice:['윤','동료','막차 출발까지 3분 남았다. 동료는 이 도시에 남을지 떠날지 결정하지 못했다.','윤은 승차권 두 장을 내려다봤다.','“같이 갈래?” 윤이 승차권 한 장을 내밀었다.'],
};
export function sample(id,c) {
    if(id==='current'){
        const rows=scene(c.chat);
        if(!rows.length) throw Error('대화가 비어 있어. 예제를 골라줘.');
        const card=c.getCharacterCardFields();
        return {actor:c.name2,user:c.name1,personality:String(card.personality||card.description||'').slice(0,600),rows};
    }
    const [actor,user,personality,first,last]=examples[id];
    const reply=id==='daily';
    return {actor,user,personality,rows:[
        {name:actor,role:'character',text:first},
        {name:reply?user:actor,role:reply?'user':'character',text:last}
    ]};
}
export async function compare({data,settings,analyze,generate,valid,write,profile}) {
    const prompt=JSON.stringify(data).replaceAll('{{','\\u007b\\u007b');
    const base='Write the next in-character RP reply in Korean as actor. Use the supplied scene data. Output only the reply.';
    for(const enabled of [false,true]){
        if(!valid()) return;
        const analysis=enabled ? await analyze(data) : {};
        if(!valid()) return;
        const extra=enabled ? compose({settings,rows:data.rows,actor:data.actor,type:'normal',profile,...analysis}).prompt : '';
        const answer=await generate({prompt,systemPrompt:extra ? base+'\n'+extra : base,trimNames:false});
        if(!valid()) return;
        if(typeof answer!=='string'||!answer.trim()) throw Error('모델이 빈 응답을 보냈어.');
        write(enabled,answer.trim(),analysis.note);
    }
}
