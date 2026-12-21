// Unlisted beta settings are left intact by the settings drawer.
export const controls = {
    mode:['분석 방식',{base:'기본 · 로컬',helper:'기존 AI',jev:'Jev 직접 연결',server:'Jev 서버 연결'}],
    combine:['Jev와 기존 AI 결합',false],
    writer:['작가 모드 · 기존 AI 사용',false],
    writerTimeout:['작가 대기 시간',{'12':'12초','18':'18초 · 기본','30':'30초','45':'45초'}],
    intensity:['연출 개입 강도',{auto:'자동',low:'절제',balanced:'균형',high:'적극'}],
    genre:['장르',{auto:'자동',일상:'일상',추리:'추리',스릴러:'스릴러',공포:'공포',로맨스:'로맨스',모험:'모험',코미디:'코미디',정치:'정치',판타지:'판타지'}],
    freedom:['창작 자유도',{limited:'제한적',strict:'엄격',free:'자유'}],
    autonomy:['NPC 자율성',{normal:'보통',low:'낮음',high:'높음'}],
    pace:['행동 속도',{normal:'보통',slow:'느림',fast:'빠름'}],
    relationship:['관계 발전',{normal:'보통',slow:'느림',fast:'빠름'}],
    resolution:['사건 해결',{normal:'보통',slow:'느림',fast:'빠름'}],
    clues:['복선 활용',{auto:'자동',off:'끄기',active:'적극'}],
    mistakes:['오해와 실수',{auto:'자동',off:'끄기',active:'적극'}],
    offstage:['장면 밖 활동',true],
    styleMode:['문체 유지',{auto:'자동',soft:'약하게',strong:'강하게'}],
    detail:['묘사 밀도',{normal:'표준',brief:'간결',full:'풍부'}],
    explore:['미발동 로어북 탐색',false],
    spoilers:['스포일러 방지',{full:'완전',partial:'부분',off:'해제'}],
    enabled:['이 채팅에서 사용',false],
};
export function writerWaitSeconds(v){
    const value=typeof v==='number'?String(v):v;
    return typeof value==='string'&&Object.hasOwn(controls.writerTimeout[1],value)?Number(value):18;
}
export function studioSettings(values={}){
    const out={};
    for(const [k,[,opts]] of Object.entries(controls)){
        const v=values[k];
        if(k==='writerTimeout'){
            out[k]=String(writerWaitSeconds(v));
            continue;
        }
        out[k]=typeof opts==='boolean'?(typeof v==='boolean'?v:opts)
            :typeof v==='string'&&Object.hasOwn(opts,v)?v:Object.keys(opts)[0];
    }
    return out;
}
export function usesWriter(settings){
    return settings.writer && (settings.mode==='helper'||(['jev','server'].includes(settings.mode)&&settings.combine));
}
