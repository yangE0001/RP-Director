import test from 'node:test';
import assert from 'node:assert/strict';
import {checkCanon} from '../canon-check.js';

const people={actor:'Milo',user:'Emma'};
const parent=(relation,status)=>({owner:'Milo',subject:'',relation,status,explicit:true});
const gone=[parent('father','dead'),parent('mother','dead')];
const living=[parent('father','alive'),parent('mother','alive')];
const run=(text,facts=gone)=>checkCanon(text,facts,people);
const clear={status:'clear',reason:''};

test('past gifts, recollections and historic present do not imply survival today',()=>{
    for(const text of [
        'He still wore the ring his father gave him on his tenth birthday.',
        '열 살 때 아버지가 물려주신 반지를 꺼냈다.', '아버지는 내게 반지를 건네며 말했다.',
        '그가 기억하는 어린 시절, 아버지는 아직 살아 계신다.', '그때 아버지는 아직 살아 계셨다.',
        '회상 속에서 아버지는 지금 나에게 말씀하고 계신다.',
        '어린 시절의 회상. 지금 아버지가 내게 말을 걸고 계신다.',
        'In his memory his father is still alive.', 'He remembered his father speaking to him.',
        'In this flashback, my father is talking to me right now.',
        'He was still young when his father was alive.', 'His father was executed years later.',
        'His mother did not survive the night.', '아버지는 저택에서 처형당했다.'
    ])assert.deepEqual(run(text),clear,text);
});

test('explicit execution and non-survival attach to the right parent',()=>{
    for(const text of [
        'My father was executed.', 'Milo’s father had been executed before dawn.',
        'My mother did not survive the day.', 'My mother didn’t survive the night.',
        'My mother did not survive.', '아버지가 처형되었다.', '아버지는 저택에서 처형당했다.',
        'My mother did not survive childbirth.', '어머니는 충격으로 돌아가셨다.', '아버지는 처형을 당했다.',
        '아버지께서는 영지에서 처형되셨다.', '어머니는 그날을 넘기지 못했다.',
        '어머니께서 그날 밤을 넘기지 못하셨다.', '어머니는 살아남지 못했다.'
    ])assert.deepEqual(run(text,living),{status:'conflict',reason:'death'},text);
    const mixed=[parent('mother','alive'),parent('father','dead')];
    assert.deepEqual(run('His father was executed. His mother survived.',mixed),clear);
    assert.deepEqual(run('어머니는 아버지가 처형된 후에야 도착했다.',mixed),clear);
    assert.deepEqual(run('My father was executed. My mother did not survive the day.',mixed),
        {status:'conflict',reason:'death'});
});

test('present real-time speech is evidence only against a confirmed death',()=>{
    for(const text of [
        'My father is talking to me right now.', 'Right now his mother is speaking to him.',
        'My father is currently talking to me.', 'His father is speaking to him now.',
        '아버지는 지금 나와 이야기하고 계신다.', '지금 어머니가 내게 말을 걸고 계신다.',
        '아버지께서 지금 내게 말씀하고 계신다.', 'His father is still alive.', '아버지가 지금도 살아 계시다.'
    ])assert.deepEqual(run(text),{status:'conflict',reason:'alive'},text);
    assert.deepEqual(run('My father is talking to me right now.',[parent('father','unknown')]),clear);
});

test('exclude negations, hearsay, other owners and figurative or uncertain fates',()=>{
    for(const text of [
        'His father was sentenced to be executed.', 'His father was never executed.',
        'He denied that his father was executed.', 'They say my father was executed.',
        'Your father was executed.', 'Her father-in-law was executed.', 'Emma’s father was executed.',
        'My father executed the order.', 'My father’s sentence was executed.',
        'My father was executed in effigy.', 'My father was almost executed.',
        'My mother did not survive unscathed.', 'My mother did not survive the day without help.',
        'My mother did not survive, or so I was told.', 'He reported that my mother was executed.',
        'He thought his mother did not survive the day.', 'His mother did not survive the night?',
        '아버지가 처형된 것은 아니다.', '아버지가 처형당했다는 소문은 거짓이다.',
        '아버지가 처형당했다고 들었다.', '어머니께서 그날을 넘기지 못했다면 어땠을까.',
        '네 아버지는 처형당했다.', '내 아버지의 친구가 처형당했다.', '그는 아버지가 처형됐다고 믿었다.'
    ])assert.deepEqual(run(text,living),clear,text);
    for(const text of [
        'In a dream my father is talking to me right now.', 'His father is alive in his memories.',
        'In a dream, I met him. My father is talking to me right now.',
        'My father is alive in my heart.', '아버지가 아직 살아 계신다고 한다.',
        'His father is talking to him right now through a recording.', 'The ghost of my father is talking to me right now.',
        'They say his mother is alive.', '그의 기억 속 아버지는 여전히 살아 계신다.',
        '아버지는 지금 녹음 속에서 내게 말씀하고 계신다.', '꿈에서 아버지는 지금 내게 말씀하고 계신다.',
        '아버지는 지금 내게 말씀하고 계신다고 들었다.', '아버지는 여전히 마음속에 살아 계시다.',
        '아버지는 지금 나와 이야기하고 계신다면 좋을 텐데.', 'His father is talking to a stranger.'
    ])assert.deepEqual(run(text),clear,text);
});
