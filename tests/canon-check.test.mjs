import test from 'node:test';
import assert from 'node:assert/strict';
import {checkCanon} from '../canon-check.js';

const people={actor:'James',user:'Liz'};
const mom={relation:'mother',subject:'Lady Nora Moss',owner:'James',status:'alive',source:'active',explicit:true};
const dad={relation:'father',subject:'Lord Paul Moss',owner:'James',status:'dead',source:'card',explicit:true};
const run=(text,facts=[mom,dad])=>checkCanon(text,facts,people);

test('checks exact family role, including a late mother nested inside the godmother phrase',()=>{
    for(const text of [
        '“여사께서는 돌아가신 제 어머니의 대모이십니다.”',
        '“그분은 돌아가신 저의 어머니의 친구시지.”',
        '그의 어머니가 돌아가셨다.', '어머니께서 벌써 세상을 떠나셨다.',
        '그의 어머니께선 이미 돌아가셨다.', '어머니가 내가 열 살 때 돌아가셨다.',
        '내 어머니께서 돌아가신 뒤로는 말이야.', '어머니가 세상을 떠난 뒤 그는 웃지 않았다.',
        '어머니의 죽음을 기억했다.', '고인이 된 내 어머니의 편지야.', '친어머니를 여의고 홀로 살았다.',
        "She was my late mother's godmother.", 'His mother had died.', 'James’s mother died.',
        'My mother was already dead.', 'My mother’s death came as a shock.',
        'My mother passed away last year.', 'The death of his mother changed him.',
        'Lady Nora Moss died very young.', 'Nora passed away yesterday.'
    ])assert.deepEqual(run(text),{status:'conflict',reason:'death'},text);
});

test('checks present survival and explicit denials of a named relationship',()=>{
    for(const text of ['His father is still alive.','Paul is alive!','아버지는 아직 살아 계십니다.'])
        assert.deepEqual(run(text),{status:'conflict',reason:'alive'},text);
    for(const text of ['Nora is not my mother.',"Lady Nora Moss isn't his mother.",'Nora Moss는 제 어머니가 아닙니다.'])
        assert.deepEqual(run(text),{status:'conflict',reason:'relationship'},text);
    assert.deepEqual(run("My father died. My mother is alive."),{status:'clear',reason:''});
});

test('unconfirmed parental death triggers review, never infer survival from silence',()=>{
    const s='돌아가신 제 어머니가 남긴 말입니다.';
    for(const facts of [[],[{...mom,subject:'',status:'unknown',explicit:false}],[{...mom,owner:'Liz'}]])
        assert.deepEqual(run(s,facts),{status:'review',reason:'death'});
    assert.deepEqual(run('His mother died.',[{...mom,status:'dead'},mom]),{status:'review',reason:'death'});
    assert.deepEqual(run('My mother died.',[{...mom,subject:''}]),{status:'conflict',reason:'death'});
    assert.deepEqual(run('어머니는 돌아가신 아버지를 그리워했다.',[mom]),{status:'clear',reason:''});
    assert.deepEqual(run('제 어머니가 돌아가셨다.',[{...mom,explicit:false}]),{status:'review',reason:'death'});
    assert.deepEqual(run('A pleasant morning.',[]),{status:'unchecked',reason:''});
    assert.deepEqual(run('Nora was walking down the stairs.',[]),{status:'unchecked',reason:''});
    assert.deepEqual(run('',[mom]),{status:'unchecked',reason:''});
});

test('do not transfer a death from a different relative, speaker or possessor',()=>{
    for(const text of [
        '돌아가신 분은 제 어머니의 대모이십니다.', '어머니는 돌아가신 아버지를 그리워했다.',
        '아버지가 돌아가신 뒤 어머니가 자리를 지켰다.', '어머니의 대모가 돌아가셨다.',
        '네 어머니가 돌아가셨어.', '리즈의 어머니가 돌아가셨다.', '당신의 돌아가신 어머니 이야기야.',
        'My father died before my mother came home.', 'His mother buried his father.',
        'My mother’s godmother died.', 'My mother mourned her dead husband.',
        'Your mother died last year.', "Liz’s late mother was a singer.", 'The death of your mother shocked us.',
        "My father's mother died.", 'His late father adored his mother.', 'Honora died.',
        'His father was alive when he started school.', '아버지가 살아 계셨을 때의 일이다.'
    ])assert.deepEqual(run(text),{status:'clear',reason:''},text);
});

test('do not convert fear, lies, questions, negation and figurative speech into established history',()=>{
    for(const text of [
        '“어머니가 돌아가셨다고?”', '어머니가 돌아가셨다면 어땠을까.', '어머니가 죽었다는 소문이 돌았다.',
        '어머니가 돌아가셨다고 생각했다.', '어머니가 돌아가신 것은 아니다.', '어머니가 돌아가시지 않았다.',
        '그는 어머니가 죽었다고 거짓말했다.', '어머니가 죽은 줄 알았다.', '어머니가 죽었을까 봐 겁이 났다.',
        '“어머니가 돌아가셨어.” 그는 거짓말을 했다.', '어머니의 죽음을 상상하기 싫었다.',
        'If my mother died, I would cry.', 'I thought his mother died.', '“My mother died.” He lied.',
        'My mother is dead tired.', 'My mother died of laughter.', 'My mother never died.',
        'His mother was not dead.', 'His mother died?', 'My mother was dead to me.', 'In an imaginary scene my mother died.', 'Nora is not my mother-in-law.',
        'He lied about his mother’s death.', 'The rumor that Nora died was a hoax.',
        'She feared that her mother had died.', 'I dreamed my mother was dead.'
    ])assert.deepEqual(run(text),{status:'clear',reason:''},text);
});
