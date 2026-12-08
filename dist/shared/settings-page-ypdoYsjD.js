import{t as U}from"./tts-relay-contract-C_HEu5mm.js";import{c as H,i as G,n as J}from"./config-s_a87Rqh.js";import{o as Q,r as V,t as P}from"./api-BOJcUNRi.js";var W=[["7f92f8afb8ec43bf81429cc1c9199cb1","AD学姐","御姐 · 女友感"],["fbe02f8306fc4d3d915e9871722a39d5","嘉岚3.0","柔和 · 顺滑"],["faccba1a8ac54016bcfc02761285e67f","温柔动听女声","温柔 · 舒缓"],["6ce7ea8ada884bf3889fa7c7fb206691","御女茉莉","御女 · 轻柔"],["5c353fdb312f4888836a9a5680099ef0","女大学生","日常 · 明亮"],["a1417155aa234890aab4a18686d12849","毕业季温情女学生","温情 · 柔和"],["bf6c479f5a384b8d857310030035824b","活力女声","自然 · 叙事"],["57eab548c7ed4ddc974c4c153cb015b2","女主播","亲切 · 清晰"],["b7f6ea6bf21246de894f6b9b499add43","陶衿","沉稳 · 温柔"],["e46d11a7ce9147de9eca8f4c778d1883","工商旅游001女","清晰 · 专业"],["c5c17c9709384ba9a4b294662a2af0b1","千早爱音","清亮 · 少女"],["0eb38bc974e1459facca38b359e13511","赛马娘","元气 · 偏快"],["54a5170264694bfc8e9ad98df7bd89c3","丁真","温和 · 松弛"],["c7cbda1c101c4ce8906c046f01eca1a2","董宇辉","温暖 · 沉稳"],["4f201abba2574feeae11e5ebf737859e","王琨声音模型","清晰 · 干练"],["59cb5986671546eaa6ca8ae6f29f6d22","央视配音","专业 · 旁白"],["dd43b30d04d9446a94ebe41f301229b5","宣传片（大气浑厚）","低沉 · 浑厚"],["6fc59d2b56cf402eb572934114c8d8aa","仿真人男声（故事旁白）","沉稳 · 叙事"],["21082ac382d945e29aea354e90380f11","仿真人男声（日常活力）","自然 · 热情"],["b4bdf5dc66004241a21ff2df165bf442","影视解说","有张力 · 自信"],["bbfff76fd7c74f35a04a33366574f2d6","江湖","沉稳 · 书卷气"],["80cf680e668c44fc8d5795f80d903f7a","贾小军","纪录片 · 低沉"],["ca8fb681ce2040958c15ede5eef86177","郑翔洲","干练 · 有力"],["7c66db6e457c4d53b1fe428a8c547953","郭德纲","松弛 · 口语"]].map(([o,u,l],d)=>{const m=d<12;return{value:o,name:u,gender:m?"female":"male",tags:[m?"女声":"男声",l]}});function X(o,u){const l=o.trim().toLowerCase();return W.filter(d=>(!u||d.gender===u)&&`${d.name} ${d.tags.join(" ")}`.toLowerCase().includes(l))}function Z(o,u=V){let l;function d(){l?.abort(),l=null}return{cancel:d,async run(m){d();const a=new AbortController;l=a,o("loading");try{const b=await u(m,a.signal);l===a&&o("results",b)}catch(b){l===a&&o("failed",void 0,b)}finally{l===a&&(l=null)}}}}var ae=`<template id="connection">
        <h2>连接设置</h2>
        <form id="connection" class="connection connection-with-address">
            <label class="address">API 地址
                <input id="address" type="url" spellcheck="false" placeholder="留空使用 Fish Audio 官网" disabled>
            </label>
            <label>请求方式
                <select id="delivery" disabled></select>
            </label>
            <label class="key">API Key
                <input id="key" type="password" autocomplete="off" spellcheck="false" placeholder="粘贴 Fish Audio API Key" disabled>
            </label>
            <label class="model">合成模型 <select id="model" disabled></select></label>
            <button id="save-connection" type="submit" disabled>保存连接</button>
        </form>
</template>

<template id="library">
            <form id="search" class="filters" role="search">
                <div class="find">
                    <input id="query" type="search" aria-label="搜索音色" placeholder="搜索音色，如 御姐、温柔" autocomplete="off">
                    <button type="submit" class="accent">在线搜索</button>
                </div>
                <div class="refine">
                    <div class="gender" role="group" aria-label="按性别筛选">
                        <button type="button" data-gender="" aria-pressed="true">全部</button>
                        <button type="button" data-gender="female" aria-pressed="false">女声</button>
                        <button type="button" data-gender="male" aria-pressed="false">男声</button>
                    </div>
                    <select id="language" aria-label="音色语言">
                        <option value="zh">中文</option>
                        <option value="">不限语言</option>
                        <option value="ja">日语</option>
                        <option value="en">英语</option>
                    </select>
                    <select id="sort" aria-label="音色排序">
                        <option value="task_count">热度</option>
                        <option value="score">综合分</option>
                        <option value="created_at">最新</option>
                    </select>
                </div>
            </form>
            <div class="list-heading">
                <span id="search-status" role="status"></span>
                <button type="button" id="recommendations" class="plain" hidden>回到推荐</button>
            </div>
            <ul class="voice-list" id="results"></ul>
</template>

<template id="favorites">
            <form id="add-voice" class="add-voice">
                <input id="voice-id" aria-label="音色 ID" placeholder="音色 ID" required spellcheck="false">
                <input id="voice-name" aria-label="音色名称" placeholder="名称（选填）">
                <button type="submit">按 ID 收藏</button>
            </form>
            <div class="empty" id="no-favorites">
                <p>还没有收藏的音色</p>
                <button type="button" id="browse-voices">去选音色</button>
            </div>
            <ul class="voice-list" id="saved-voices"></ul>
    <dialog id="rename-voice">
        <form id="rename-form">
            <label>音色名称 <input id="rename-name" required></label>
            <div class="voice-actions">
                <button type="button" id="cancel-rename">取消</button>
                <button type="submit" class="accent">保存名称</button>
            </div>
        </form>
    </dialog>
</template>
`,n=o=>document.getElementById(o),c={recommended:"推荐音色",noRecommendations:"推荐里没有匹配的音色，可以试试在线搜索。",searching:"正在搜索在线音色…",online:o=>o?`在线音色 · ${o}`:"没有找到匹配的音色，试试别的关键词。",dirty:"请先保存上方的连接设置。",favorited:o=>`已收藏「${o}」`,alreadySaved:o=>`「${o}」已在我的音色里`,defaultVoice:o=>`已用「${o}」朗读`,renamed:o=>`已改名为「${o}」`,removed:o=>`已移除「${o}」`,playback:"试听",favorite:"收藏",favoriteSaved:"已收藏",use:"设为默认",current:"默认朗读",rename:"改名",remove:"移除"};function oe({showView:o,report:u,preview:l,pending:d,save:m}){let a,b="",y=!1,L,g,O,j;function R(e,t="",i=!1){const s=n(e);s.textContent=t,s.dataset.error=String(i)}const A=Z((e,t,i)=>{g=e,O=i,e==="results"&&(L=t),h()},(e,t)=>V(e,t,a));function h(){const e=L??X(n("query").value,b);R("search-status",g==="loading"?c.searching:g==="failed"?O?.message??P.catalogUnavailable:L?c.online(e.length):e.length?c.recommended:c.noRecommendations,g==="failed"),n("recommendations").hidden=!y,F(n("results"),e,!1)}function F(e,t,i){const s=e.contains(document.activeElement)?document.activeElement:null,S=new Set(a.favorites.map(r=>r.value)),w=a.defaultVoice;e.replaceChildren(...t.map(r=>{const I=document.createElement("li");I.className="voice-row";const $=document.createElement("div"),N=document.createElement("strong");if(N.textContent=r.name,$.append(N),r.tags?.length){const f=document.createElement("small");f.textContent=r.tags.slice(0,3).join(" · "),$.append(f)}const C=document.createElement("div");C.className="voice-actions";function k(f,M,Y,z=!1){const v=document.createElement("button");v.type="button",v.dataset.action=M,v.dataset.voice=r.value,v.textContent=f,v.setAttribute("aria-label",`${f}：${r.name}`),v.disabled=z,v.addEventListener("click",Y),C.append(v)}if(k(c.playback,"preview",()=>T(r)),i){if(w===r.value){const f=document.createElement("span");f.className="current",f.textContent=c.current,C.append(f)}else k(c.use,"default",()=>m({defaultVoice:r.value},{message:c.defaultVoice(r.name)}));k(c.rename,"rename",()=>B(r)),k(c.remove,"remove",()=>m(H(a,r.value),{message:c.removed(r.name)}))}else{const f=S.has(r.value);k(f?c.favoriteSaved:c.favorite,"favorite",()=>x(r),f)}return I.append($,C),I})),s&&[...e.querySelectorAll("button")].find(r=>!r.disabled&&r.dataset.voice===s.dataset.voice&&r.dataset.action===s.dataset.action)?.focus({preventScroll:!0})}function _(){const e=a.favorites;n("favorite-count").textContent=e.length||"",n("no-favorites").hidden=e.length!==0,F(n("saved-voices"),e,!0)}function D(){return{baseUrl:n("address").value.trim(),connection:n("delivery").value,apiKey:n("key").value.trim(),model:n("model").value}}function E(){return a&&Object.entries(D()).some(([e,t])=>t!==a[e])}function p(e=!1){e&&(n("address").value=a.baseUrl,n("delivery").value=a.connection,n("key").value=a.apiKey,n("model").value=a.model);for(const t of["address","delivery","key","model"])n(t).disabled=!a||d()==="connection";n("save-connection").disabled=!!d()||!E()}function x(e,t){if(!a||d())return;const{value:i,name:s}=e,S=a,w=G(S,{value:i,name:s});if(!w.favorites){u(c.alreadySaved(S.favorites.find(r=>r.value===i).name));return}m(w,{message:c.favorited(s),afterSave:t})}function B(e){!a||d()||(j=e.value,n("rename-name").value=e.name,n("rename-voice").showModal(),n("rename-name").select())}function T(e){if(!(!a||d())){if(E()||!a.apiKey){u(E()?c.dirty:P.keyRequired,!0),o("connection"),n(E()?"save-connection":"key").focus();return}u(),l.start(e)}}function q(){if(!a||d()==="connection")return;const{baseUrl:e,connection:t}=D();if(e!==a.baseUrl||t!==a.connection){u(c.dirty,!0),o("connection"),n("save-connection").focus();return}u(),y=!0,A.run({query:n("query").value,language:n("language").value,gender:b,sort:n("sort").value}).catch(i=>console.error("[Fish TTS]",i))}function K(){A.cancel(),y=!1,L=void 0,g=void 0,O=void 0,h()}for(const e of J)n("model").append(new Option(e,e));n("delivery").append(new Option("浏览器直连",U.direct),new Option("由酒馆发送",U.server)),window.addEventListener("pagehide",A.cancel),n("key").addEventListener("input",()=>p()),n("model").addEventListener("change",()=>p()),n("delivery").addEventListener("change",()=>p()),n("address").addEventListener("input",()=>{const e=a;n("address").value.trim()!==e.baseUrl&&n("key").value===e.apiKey&&(n("key").value=""),p()}),n("connection").addEventListener("submit",e=>{if(e.preventDefault(),!E())return;const t=D();try{Q(t.baseUrl,t.connection===U.server)}catch{u(P.invalidAddress,!0),n("address").focus();return}const i=a;m(t,{section:"connection",afterSave(){l.stop(),(i.baseUrl!==t.baseUrl||i.connection!==t.connection)&&K()}})});for(const e of document.querySelectorAll("[data-gender]"))e.addEventListener("click",()=>{b=e.dataset.gender;for(const t of document.querySelectorAll("[data-gender]"))t.setAttribute("aria-pressed",String(t===e));y?q():h()});n("search").addEventListener("submit",e=>{e.preventDefault(),q()}),n("query").addEventListener("input",()=>{y||h()});for(const e of["language","sort"])n(e).addEventListener("change",q);return n("recommendations").addEventListener("click",K),n("browse-voices").addEventListener("click",()=>o("library")),n("add-voice").addEventListener("submit",e=>{e.preventDefault();const t=n("voice-id").value,i=n("voice-name").value,s=t.trim();s&&x({value:s,name:i.trim()||s},()=>{n("voice-id").value===t&&n("voice-name").value===i&&n("add-voice").reset()})}),n("cancel-rename").addEventListener("click",()=>n("rename-voice").close()),n("rename-form").addEventListener("submit",e=>{e.preventDefault();const t=n("rename-name").value.trim();if(!t)return;const i=a.favorites.map(s=>s.value===j?{...s,name:t}:s);n("rename-voice").close(),m({favorites:i},{message:c.renamed(t)})}),{refreshControls:p,update(e,t){a=e,p(!t||Object.hasOwn(t,"baseUrl")),(!t||Object.hasOwn(t,"favorites")||Object.hasOwn(t,"defaultVoice"))&&(_(),h())}}}export{ae as markup,oe as mount};
