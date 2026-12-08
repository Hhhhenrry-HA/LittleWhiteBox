import{t as D}from"./tts-relay-contract-CR-KHG87.js";import{r as _,t as Z,u as J,v as z}from"./config-DKICGodp.js";import{t as H}from"./tts-relay-client-RKrHC_m9.js";import{i as Q,n as W,t as X}from"./api-BfCuZ3y1.js";var ee=[["Zephyr","明亮"],["Puck","欢快"],["Charon","知性"],["Kore","坚定"],["Fenrir","激昂"],["Leda","年轻"],["Orus","坚定"],["Aoede","轻快"],["Callirrhoe","随和"],["Autonoe","明亮"],["Enceladus","气声"],["Iapetus","清晰"],["Umbriel","随和"],["Algieba","顺滑"],["Despina","顺滑"],["Erinome","清晰"],["Algenib","沙哑"],["Rasalgethi","知性"],["Laomedeia","欢快"],["Achernar","柔和"],["Alnilam","坚定"],["Schedar","平稳"],["Gacrux","成熟"],["Pulcherrima","直率"],["Achird","亲切"],["Zubenelgenubi","随性"],["Vindemiatrix","温柔"],["Sadachbia","活泼"],["Sadaltager","博学"],["Sulafat","温暖"]].map(([r,h])=>({value:r,name:r,tags:[h]}));function te(r){const h=r.trim().toLowerCase();return ee.filter(g=>`${g.name.toLowerCase()} ${g.tags[0]}`.includes(h))}var le=`<template id="connection">
        <h2>连接设置</h2>
        <form id="connection" class="connection connection-with-address">
            <div class="address address-with-reset">
                <label for="address">API 地址</label>
                <button id="reset-address" class="plain" type="button" disabled>恢复官方地址</button>
                <input id="address" type="url" spellcheck="false" autocomplete="off" disabled>
            </div>
            <label>请求方式
                <select id="delivery" disabled></select>
            </label>
            <label class="key">API Key
                <input id="key" type="password" autocomplete="off" spellcheck="false" disabled>
            </label>
            <div class="model-picker">
                <label for="model">合成模型</label>
                <input id="model" list="models" required spellcheck="false" autocomplete="off" placeholder="填写模型 ID" disabled>
                <datalist id="models"></datalist>
                <button id="pull-models" type="button" disabled>拉取模型</button>
                <select id="pulled-models" aria-label="选择拉取到的语音模型" hidden></select>
                <span id="model-status" role="status" hidden></span>
            </div>
            <button id="save-connection" type="submit" disabled>保存连接</button>
        </form>
</template>

<template id="library">
            <form id="search" class="filters" role="search">
                <div class="find">
                    <input id="query" type="search" aria-label="搜索音色" placeholder="音色名或特点，如 柔和" autocomplete="off">
                    <button type="submit" class="accent">在线搜索</button>
                </div>
                <div class="refine">
                    <select id="language" aria-label="在线音色语言">
                        <option value="">不限语言</option>
                        <option value="cmn-CN">普通话</option>
                        <option value="en-US">美式英语</option>
                        <option value="en-GB">英式英语</option>
                        <option value="ja-JP">日语</option>
                    </select>
                    <select id="gender" aria-label="在线音色性别">
                        <option value="">不限性别</option>
                        <option value="female">女声</option>
                        <option value="male">男声</option>
                        <option value="neutral">中性声</option>
                    </select>
                </div>
            </form>
            <div class="list-heading">
                <span id="search-status" role="status"></span>
                <button type="button" id="featured" class="plain" hidden>回到精选</button>
            </div>
            <ul class="voice-list" id="results"></ul>
            <button type="button" id="more" hidden>加载更多</button>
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
</template>
`,e=r=>document.getElementById(r),s={dirty:"请先保存连接设置。",recommended:"精选音色",empty:"没有匹配的音色。",searching:"正在搜索…",online:r=>`在线音色 · ${r}`,preview:"试听",favorite:"收藏",favorited:"已收藏",use:"设为默认",default:"默认朗读",remove:"移除",pullingModels:"正在拉取模型…",chooseModel:"选择拉取到的语音模型",noModels:"列表里没有标为 TTS 的模型，可以手填模型 ID。",pullTimeout:"拉取模型超时，可以重试或手填模型 ID。",modelKeyRequired:"请先填写 Gemini API Key。"};function se({showView:r,report:h,preview:g,pending:S,save:w}){let l,d,c,y="",m;function V(t,n="",o=!1){e(t).textContent=n,e(t).dataset.error=String(o)}const x=()=>({baseUrl:e("address").value.trim(),connection:e("delivery").value,apiKey:e("key").value.trim(),model:e("model").value.trim()}),E=()=>l&&Object.entries(x()).some(([t,n])=>n!==l[t]);function C(t,n){V("model-status",t,n),e("model-status").hidden=!t}function k(){m?.abort(),m=void 0,e("pulled-models").replaceChildren(),e("pulled-models").hidden=!0,C()}function M({baseUrl:t,connection:n}){try{return z(t,n===D.server)}catch{e("address").setCustomValidity(H.invalidAddress),e("address").reportValidity()}}async function U(){const t=x(),n=M(t);if(!n)return;if(!t.apiKey&&new URL(n).origin==="https://generativelanguage.googleapis.com"){C(s.modelKeyRequired,!0),e("key").focus();return}k();const o=new AbortController,a=AbortSignal.timeout(3e4);m=o,C(s.pullingModels),v();try{const f=await W(t,AbortSignal.any([o.signal,a]));if(m!==o)return;e("pulled-models").replaceChildren(new Option(s.chooseModel,""),...f.map(i=>new Option(i,i))),e("pulled-models").hidden=!f.length,C(f.length?"":s.noModels)}catch(f){m===o&&C(a.aborted?s.pullTimeout:f.message,!0)}finally{m===o&&(m=void 0,v())}}function K(t,n,o){const a=t.contains(document.activeElement)?document.activeElement:null,f=l?.favorites??[];t.replaceChildren(...n.map(i=>{const T=document.createElement("li");T.className="voice-row";const q=document.createElement("div"),R=document.createElement("strong");if(R.textContent=i.name,q.append(R),i.tags?.length){const u=document.createElement("small");u.textContent=i.tags.join(" · "),q.append(u)}const A=document.createElement("div");A.className="voice-actions";function O(u,p,F,Y=!1){const b=document.createElement("button");b.type="button",b.textContent=u,b.dataset.action=p,b.dataset.voice=i.value,b.disabled=Y,b.setAttribute("aria-label",`${u}：${i.name}`),b.addEventListener("click",F),A.append(b)}if(O(s.preview,"preview",()=>j(i)),o){const u=l.defaultVoice===i.value;if(u){const p=document.createElement("span");p.className="current",p.textContent=s.default,A.append(p)}else O(s.use,"default",()=>w({defaultVoice:i.value}));O(s.remove,"remove",()=>w({favorites:f.filter(p=>p.value!==i.value),...u?{defaultVoice:""}:{}}))}else{const u=f.some(p=>p.value===i.value);O(u?s.favorited:s.favorite,"favorite",()=>P(i),u)}return T.append(q,A),T})),a&&([...t.querySelectorAll("button")].find(i=>!i.disabled&&i.dataset.voice===a.dataset.voice&&i.dataset.action===a.dataset.action)??t.querySelector("button"))?.focus({preventScroll:!0})}function L(){const t=c?.voices??te(e("query").value);V("search-status",d?s.searching:y||(t.length?c?s.online(t.length):s.recommended:s.empty),!!(y&&!d)),e("featured").hidden=!c&&!d&&!y,e("more").hidden=!c?.next,e("more").disabled=!!d,K(e("results"),t,!1)}function v(t=!1){t&&(e("address").value=l.baseUrl,e("delivery").value=l.connection,e("model").value=l.model,e("key").value=l.apiKey);for(const o of["address","delivery","key","model","reset-address"])e(o).disabled=!l||S()==="connection";e("pull-models").disabled=e("address").disabled||!!m,e("pulled-models").disabled=e("model").disabled;const n=e("model").value.trim();e("pulled-models").value=[...e("pulled-models").options].some(o=>o.value===n)?n:"",e("save-connection").disabled=!!S()||!E()}function $(){const{favorites:t}=l;e("favorite-count").textContent=t.length||"",e("no-favorites").hidden=t.length!==0,K(e("saved-voices"),t,!0)}function P({value:t,name:n},o){!l||l.favorites.some(a=>a.value===t)||w({favorites:[...l.favorites,{value:t,name:n}]},{afterSave:o})}function B(){return!l||S()?!1:E()||!_(l)?(h(E()?s.dirty:X.configure,!0),r("connection"),e(E()?"save-connection":"key").focus(),!1):!0}function j(t){B()&&(h(),g.start(t))}function G(){d?.abort(),d=void 0,c=void 0,y="",L()}async function I(t=!1){if(!B())return;h(),d?.abort();const n=new AbortController;d=n;const o=t?c.filters:{query:e("query").value,language:e("language").value,gender:e("gender").value};L();try{const a=await Q(l,{...o,pageToken:t?c.next:""},n.signal);if(d!==n)return;c={filters:o,next:a.next,voices:t?[...c.voices,...a.voices]:a.voices},y=""}catch(a){d===n&&(y=a.message)}finally{d===n&&(d=void 0,L())}}e("address").placeholder=J,e("delivery").append(new Option("浏览器直连",D.direct),new Option("由酒馆发送",D.server));for(const t of Z)e("models").append(new Option(t,t));window.addEventListener("pagehide",()=>{d?.abort(),m?.abort()});function N(){e("key").value="",e("address").setCustomValidity(""),k(),v()}e("address").addEventListener("input",N),e("reset-address").addEventListener("click",()=>{e("address").value&&(e("address").value="",N(),e("address").focus())}),e("key").addEventListener("input",()=>{k(),v()}),e("model").addEventListener("input",()=>v()),e("pull-models").addEventListener("click",()=>{U().catch(t=>console.error("[Gemini TTS]",t))}),e("pulled-models").addEventListener("change",()=>{e("pulled-models").value&&(e("model").value=e("pulled-models").value),v()}),e("delivery").addEventListener("change",()=>{e("address").setCustomValidity(""),k(),v()}),e("connection").addEventListener("submit",t=>{if(t.preventDefault(),!E())return;const n=x();M(n)&&w(n,{section:"connection",afterSave(){g.stop(),G()}})}),e("browse-voices").addEventListener("click",()=>r("library")),e("search").addEventListener("submit",t=>{t.preventDefault(),I().catch(n=>console.error("[Gemini TTS]",n))}),e("query").addEventListener("input",()=>{c||L()});for(const t of["language","gender"])e(t).addEventListener("change",()=>{(c||d)&&I().catch(n=>console.error("[Gemini TTS]",n))});return e("featured").addEventListener("click",G),e("more").addEventListener("click",()=>{I(!0).catch(t=>console.error("[Gemini TTS]",t))}),e("add-voice").addEventListener("submit",t=>{t.preventDefault();const n=e("voice-id").value,o=e("voice-name").value,a=n.trim();a&&P({value:a,name:o.trim()||a},()=>{e("voice-id").value===n&&e("voice-name").value===o&&e("add-voice").reset()})}),{refreshControls:v,update(t,n){l=t,v(!n||Object.hasOwn(n,"baseUrl")),(!n||Object.hasOwn(n,"favorites")||Object.hasOwn(n,"defaultVoice"))&&($(),L())}}}export{le as markup,se as mount};
