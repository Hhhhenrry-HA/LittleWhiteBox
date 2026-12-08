var P=`<template id="reading">
    <h2>朗读设置</h2>
    <form>
        <fieldset disabled>
            <div class="tts-common-options">
                <label><input type="checkbox" name="autoSpeak"> AI 回复后自动朗读</label>
                <label><input type="checkbox" name="showFloorButton"> 显示楼层播放器</label>
                <label><input type="checkbox" name="showFloatingButton"> 显示悬浮播放器</label>
            </div>
            <label class="tts-common-speed" for="tts-common-speed">语速
                <input id="tts-common-speed" type="range" name="speed" min="0.5" max="2" step="0.1">
                <output for="tts-common-speed"></output>
            </label>
            <h3>文本过滤</h3>
            <p>适用于自动、楼层和悬浮朗读。起始或结束可以单独留空。</p>
            <div class="tts-common-rule-header">
                <strong>跳过区间</strong>
                <button type="button" data-add-rule="skipRanges">添加跳过规则</button>
            </div>
            <div data-rules="skipRanges"></div>
            <div class="tts-common-rule-header">
                <label><input type="checkbox" name="readRangesEnabled"> 只读区间（仅朗读匹配内容）</label>
                <button type="button" data-add-rule="readRanges">添加只读规则</button>
            </div>
            <div data-rules="readRanges"></div>
            <div class="tts-common-actions">
                <button class="tts-common-primary" type="submit">保存朗读设置</button>
                <span role="status"></span>
            </div>
        </fieldset>
    </form>
</template>

<template id="cache">
    <h2>本机缓存</h2>
    <dl class="tts-common-stats">
        <div><dt>缓存条数</dt><dd data-stat="count">—</dd></div>
        <div><dt>占用空间</dt><dd data-stat="sizeMB">—</dd></div>
        <div><dt>命中</dt><dd data-stat="hits">—</dd></div>
        <div><dt>未命中</dt><dd data-stat="misses">—</dd></div>
    </dl>
    <form>
        <fieldset disabled>
            <div class="tts-common-limits">
                <label>保留天数<input type="number" name="days" min="1" required></label>
                <label>最大条数<input type="number" name="maxEntries" min="10" required></label>
                <label>最大容量 (MB)<input type="number" name="maxMB" min="10" step="any" required></label>
            </div>
            <div class="tts-common-actions">
                <button class="tts-common-primary" type="submit">保存缓存设置</button>
                <span role="status" data-cache-save-status></span>
            </div>
        </fieldset>
    </form>
    <div class="tts-common-actions">
        <button type="button" data-cache-action="refresh">刷新统计</button>
        <button type="button" data-cache-action="clear-expired">清理过期</button>
        <button type="button" data-cache-action="clear-all">清空本机缓存</button>
        <span role="status" data-cache-action-status></span>
    </div>
</template>

<template id="guide">
    <section class="tts-common-guide">
        <h3>配音指令</h3>
        <p>在要读的正文前另起一行：</p>
        <p><code>[tts:speaker=音色名;emotion=情绪;context=语气提示]</code></p>
        <p>每条指令开始新的一段。参数按需填写，用分号隔开；音色可填写「我的音色」里的名字，省略则用默认音色。</p>
    </section>
</template>

<template id="rule">
    <div class="tts-common-rule">
        <input type="text" name="start" aria-label="起始" placeholder="起始">
        <input type="text" name="end" aria-label="结束" placeholder="结束">
        <button type="button" data-remove-rule>删除</button>
    </div>
</template>
`,O=window.location.origin;function q(s,a){window.parent.postMessage({type:`xb-tts:${s}`,payload:a},O)}function $(s){window.addEventListener("message",a=>{if(a.source!==window.parent||a.origin!==O)return;const{type:i,payload:o}=a.data??{};typeof i=="string"&&i.startsWith("xb-tts:")&&s(i.slice(7),o)})}function _(s){const a=new Map;let i=0;return $((o,c)=>{if(o==="config"&&s(c,null),o!=="config-saved"&&o!=="config-save-error")return;const d=a.get(c.requestId);d&&(a.delete(c.requestId),o==="config-saved"?(s(c,d.patch),d.resolve(c)):d.reject(new Error(c.message)))}),{ready:()=>q("ready"),save(o){return new Promise((c,d)=>{const f=++i;a.set(f,{patch:o,resolve:c,reject:d}),q("save-config",{requestId:f,patch:o})})}}}var l=Object.freeze({emptyRules:"暂无规则",saved:"已保存",cacheUpdated:"统计已刷新",cacheCleared:"本机缓存已清空",expiredCleared:s=>`已清理 ${s} 条过期录音`,confirmClear:"清空所有语音后端在本机保存的录音？之后再播放需要重新合成。",cacheFailed:"无法清理本机缓存，请重试。",statsUnavailable:"无法读取缓存统计，请重试。"}),A=["autoSpeak","showFloorButton","showFloatingButton","readRangesEnabled"],y=["skipRanges","readRanges"],M=["days","maxEntries","maxMB"];function T({reading:s,cache:a,guide:i,save:o,readSpeed:c,speedPatch:d}){const f=new DOMParser().parseFromString(P,"text/html"),w=e=>f.getElementById(e).content.cloneNode(!0);for(const[e,t]of Object.entries({reading:s,cache:a,guide:i}))t.classList.add("tts-common-settings"),t.prepend(w(e));const m=s.querySelector("form"),g=a.querySelector("form"),v=m.elements.namedItem("speed"),j=m.querySelector("output"),C=()=>{j.textContent=`${Number(v.value).toFixed(1)}x`};v.addEventListener("input",C);const x=Object.fromEntries(y.map(e=>[e,s.querySelector(`[data-rules="${e}"]`)]));function E(e,t={start:"",end:""}){const n=w("rule").firstElementChild;for(const r of["start","end"])n.querySelector(`[name="${r}"]`).value=t[r]??"";return e.append(n),n}function k(e){if(e.childElementCount)return;const t=document.createElement("p");t.dataset.emptyRules="",t.textContent=l.emptyRules,e.append(t)}for(const e of y){const t=x[e],n=s.querySelector(`[data-add-rule="${e}"]`);n.addEventListener("click",()=>{t.querySelector("[data-empty-rules]")?.remove(),E(t).querySelector("input").focus()}),t.addEventListener("click",r=>{const u=r.target.closest("[data-remove-rule]");if(!u)return;const b=u.parentElement,S=b.nextElementSibling||b.previousElementSibling;b.remove(),k(t),(S?.querySelector("[data-remove-rule]")??n).focus()})}function R(e){for(const t of A)m.elements.namedItem(t).checked=e[t];v.value=c(e),C();for(const t of y){const n=x[t];n.replaceChildren();for(const r of e[t])E(n,r);k(n)}}function U(){const e=Object.fromEntries(A.map(t=>[t,m.elements.namedItem(t).checked]));for(const t of y)e[t]=Array.from(x[t].querySelectorAll(".tts-common-rule"),n=>({start:n.querySelector('[name="start"]').value.trim(),end:n.querySelector('[name="end"]').value.trim()})).filter(n=>n.start||n.end);return{...e,...d(Number(v.value))}}function F(e){for(const t of M)g.elements.namedItem(t).value=e.cache[t]}function B(e){for(const t of a.querySelectorAll("[data-stat]")){const n=t.dataset.stat;t.textContent=e?n==="sizeMB"?`${e[n]} MB`:e[n]:"—"}}function I(e,t,n){const r=e.querySelector("fieldset"),u=e.querySelector('[role="status"]');return e.addEventListener("submit",async b=>{if(b.preventDefault(),r.disabled)return;const S=t();r.disabled=!0,u.textContent="";try{n(await o(S)),u.textContent=l.saved}catch(D){u.textContent=D.message}finally{r.disabled=!1}}),()=>{r.disabled=!1}}const N=I(m,U,R),z=I(g,()=>({cache:Object.fromEntries(M.map(e=>[e,g.elements.namedItem(e).valueAsNumber]))}),F),p=a.querySelector("[data-cache-action-status]"),L=[...a.querySelectorAll("[data-cache-action]")],h=e=>{for(const t of L)t.disabled=!e};for(const e of L)e.addEventListener("click",()=>{const t=e.dataset.cacheAction;t==="clear-all"&&!window.confirm(l.confirmClear)||(h(!1),p.textContent="",q("cache-action",{action:t}))});return $((e,t)=>{e==="cache-result"&&(h(!0),B(t.stats),t.failed?p.textContent=l.cacheFailed:t.action==="refresh"?p.textContent=t.stats?l.cacheUpdated:l.statsUnavailable:p.textContent=t.action==="clear-all"?l.cacheCleared:l.expiredCleared(t.removed))}),h(!1),e=>{R(e),F(e),B(e.cacheStats),p.textContent=e.cacheStats?"":l.statsUnavailable,N(),z(),h(!0)}}export{q as i,_ as n,$ as r,T as t};
