import {I} from './studio-theme.js';
import {controls} from './studio-settings.js';

export const e=v=>String(v??'').replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
export const btn=(label,action,style='',aria='')=>`<button type="button" class="${style}" data-act="${e(action)}" ${aria?'aria-label="'+e(aria)+'" title="'+e(aria)+'"':''}>${label}</button>`;
export const tag=(t,g=false)=>`<span class="tag ${g?'gold':''}">${e(t)}</span>`;
export const card=(body,cls='')=>`<article class="card ${cls}">${body}</article>`;
export const head=(n,t,action='',text='자세히')=>`<div class="hd">${I(n)}<h2>${e(t)}</h2>${action?btn(e(text)+I(8),action):''}</div>`;
export const stack=t=>'<div class="stack">'+t+'</div>';
export const row=t=>'<div class="row">'+t+'</div>';
export const two=(...parts)=>'<div class="between">'+parts.join('')+'</div>';
export const empty=t=>'<p class="blank">'+e(t)+'</p>';
export const line=(t,body,action,icon='',tail='')=>btn(icon+'<span class="grow"><b>'+e(t)+'</b><span style="display:block" class="sub">'+e(body)+'</span></span>'+tail+I(8),action,'item');
export const select=(key,options,value,form=false)=>`<select ${form?'name':'data-key'}="${key}">${Object.entries(options).map(([v,t])=>`<option value="${e(v)}" ${v===value?'selected':''}>${e(t)}</option>`).join('')}</select>`;
export const sw=(s,k)=>`<button type="button" role="switch" aria-label="${controls[k][0]}" aria-checked="${s[k]}" class="switch ${s[k]?'y':''}" data-act="set:${k}"></button>`;
export const setting=(s,k)=>`<div class="field task"><label for="rpd-val-${k}">${controls[k][0]}</label>${typeof controls[k][1]==='boolean'?sw(s,k):select(k,controls[k][1],s[k]).replace('<select ','<select id="rpd-val-'+k+'" ')}</div>`;

export const stripScores=v=>v?.calls||v?.note?.split(' / ').map(x=>/^Jev · (정체|선택 대기|감정|반복|과잉 묘사|반응 여지 필요) [01]\./.test(x)?'Jev 판독 완료':x).join(' / ')||'';
