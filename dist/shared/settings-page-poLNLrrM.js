import{t as S}from"./tts-relay-contract-C_HEu5mm.js";import{g as G,r as K,t as Y,u as _}from"./config-DGCZlpp4.js";import{t as R}from"./tts-relay-client-CJDWW4xF.js";import{r as Z,t as J}from"./api-CEDtDecg.js";var M=[["Zephyr","明亮"],["Puck","欢快"],["Charon","知性"],["Kore","坚定"],["Fenrir","激昂"],["Leda","年轻"],["Orus","坚定"],["Aoede","轻快"],["Callirrhoe","随和"],["Autonoe","明亮"],["Enceladus","气声"],["Iapetus","清晰"],["Umbriel","随和"],["Algieba","顺滑"],["Despina","顺滑"],["Erinome","清晰"],["Algenib","沙哑"],["Rasalgethi","知性"],["Laomedeia","欢快"],["Achernar","柔和"],["Alnilam","坚定"],["Schedar","平稳"],["Gacrux","成熟"],["Pulcherrima","直率"],["Achird","亲切"],["Zubenelgenubi","随性"],["Vindemiatrix","温柔"],["Sadachbia","活泼"],["Sadaltager","博学"],["Sulafat","温暖"]].map(([r,m])=>({value:r,name:r,tags:[m]}));function z(r){const m=r.trim().toLowerCase();return M.filter(b=>`${b.name.toLowerCase()} ${b.tags[0]}`.includes(m))}var ee=`<template id="connection">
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
            <label class="model">合成模型
                <input id="model" list="models" required spellcheck="false" autocomplete="off" disabled>
                <datalist id="models"></datalist>
            </label>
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
`,e=r=>document.getElementById(r),u={dirty:"请先保存连接设置。",recommended:"精选音色",empty:"没有匹配的音色。",searching:"正在搜索…",online:r=>`在线音色 · ${r}`,preview:"试听",favorite:"收藏",favorited:"已收藏",use:"设为默认",default:"默认朗读",remove:"移除"};function te({showView:r,report:m,preview:b,pending:k,save:E}){let a,s,l,p="";function U(t,n="",d=!1){e(t).textContent=n,e(t).dataset.error=String(d)}const x=()=>({baseUrl:e("address").value.trim(),connection:e("delivery").value,apiKey:e("key").value.trim(),model:e("model").value.trim()}),y=()=>a&&Object.entries(x()).some(([t,n])=>n!==a[t]);function V(t,n,d){const o=t.contains(document.activeElement)?document.activeElement:null,N=a?.favorites??[];t.replaceChildren(...n.map(i=>{const O=document.createElement("li");O.className="voice-row";const A=document.createElement("div"),P=document.createElement("strong");if(P.textContent=i.name,A.append(P),i.tags?.length){const c=document.createElement("small");c.textContent=i.tags.join(" · "),A.append(c)}const C=document.createElement("div");C.className="voice-actions";function L(c,v,B,F=!1){const f=document.createElement("button");f.type="button",f.textContent=c,f.dataset.action=v,f.dataset.voice=i.value,f.disabled=F,f.setAttribute("aria-label",`${c}：${i.name}`),f.addEventListener("click",B),C.append(f)}if(L(u.preview,"preview",()=>j(i)),d){const c=a.defaultVoice===i.value;if(c){const v=document.createElement("span");v.className="current",v.textContent=u.default,C.append(v)}else L(u.use,"default",()=>E({defaultVoice:i.value}));L(u.remove,"remove",()=>E({favorites:N.filter(v=>v.value!==i.value),...c?{defaultVoice:""}:{}}))}else{const c=N.some(v=>v.value===i.value);L(c?u.favorited:u.favorite,"favorite",()=>I(i),c)}return O.append(A,C),O})),o&&([...t.querySelectorAll("button")].find(i=>!i.disabled&&i.dataset.voice===o.dataset.voice&&i.dataset.action===o.dataset.action)??t.querySelector("button"))?.focus({preventScroll:!0})}function h(){const t=l?.voices??z(e("query").value);U("search-status",s?u.searching:p||(t.length?l?u.online(t.length):u.recommended:u.empty),!!(p&&!s)),e("featured").hidden=!l&&!s&&!p,e("more").hidden=!l?.next,e("more").disabled=!!s,V(e("results"),t,!1)}function g(t=!1){t&&(e("address").value=a.baseUrl,e("delivery").value=a.connection,e("model").value=a.model,e("key").value=a.apiKey);for(const n of["address","delivery","key","model","reset-address"])e(n).disabled=!a||k()==="connection";e("save-connection").disabled=!!k()||!y()}function $(){const{favorites:t}=a;e("favorite-count").textContent=t.length||"",e("no-favorites").hidden=t.length!==0,V(e("saved-voices"),t,!0)}function I({value:t,name:n},d){!a||a.favorites.some(o=>o.value===t)||E({favorites:[...a.favorites,{value:t,name:n}]},{afterSave:d})}function q(){return!a||k()?!1:y()||!K(a)?(m(y()?u.dirty:J.configure,!0),r("connection"),e(y()?"save-connection":"key").focus(),!1):!0}function j(t){q()&&(m(),b.start(t))}function D(){s?.abort(),s=void 0,l=void 0,p="",h()}async function w(t=!1){if(!q())return;m(),s?.abort();const n=new AbortController;s=n;const d=t?l.filters:{query:e("query").value,language:e("language").value,gender:e("gender").value};h();try{const o=await Z(a,{...d,pageToken:t?l.next:""},n.signal);if(s!==n)return;l={filters:d,next:o.next,voices:t?[...l.voices,...o.voices]:o.voices},p=""}catch(o){s===n&&(p=o.message)}finally{s===n&&(s=void 0,h())}}e("address").placeholder=_,e("delivery").append(new Option("浏览器直连",S.direct),new Option("由酒馆发送",S.server));for(const t of Y)e("models").append(new Option(t,t));window.addEventListener("pagehide",()=>s?.abort());function T(){e("key").value="",e("address").setCustomValidity(""),g()}e("address").addEventListener("input",T),e("reset-address").addEventListener("click",()=>{e("address").value&&(e("address").value="",T(),e("address").focus())});for(const t of["key","model"])e(t).addEventListener("input",()=>g());e("delivery").addEventListener("change",()=>{e("address").setCustomValidity(""),g()}),e("connection").addEventListener("submit",t=>{if(t.preventDefault(),!y())return;const n=x();try{G(n.baseUrl,n.connection===S.server)}catch{e("address").setCustomValidity(R.invalidAddress),e("address").reportValidity();return}E(n,{section:"connection",afterSave(){b.stop(),D()}})}),e("browse-voices").addEventListener("click",()=>r("library")),e("search").addEventListener("submit",t=>{t.preventDefault(),w().catch(n=>console.error("[Gemini TTS]",n))}),e("query").addEventListener("input",()=>{l||h()});for(const t of["language","gender"])e(t).addEventListener("change",()=>{(l||s)&&w().catch(n=>console.error("[Gemini TTS]",n))});return e("featured").addEventListener("click",D),e("more").addEventListener("click",()=>{w(!0).catch(t=>console.error("[Gemini TTS]",t))}),e("add-voice").addEventListener("submit",t=>{t.preventDefault();const n=e("voice-id").value,d=e("voice-name").value,o=n.trim();o&&I({value:o,name:d.trim()||o},()=>{e("voice-id").value===n&&e("voice-name").value===d&&e("add-voice").reset()})}),{refreshControls:g,update(t,n){a=t,g(!n||Object.hasOwn(n,"baseUrl")),(!n||Object.hasOwn(n,"favorites")||Object.hasOwn(n,"defaultVoice"))&&($(),h())}}}export{ee as markup,te as mount};
