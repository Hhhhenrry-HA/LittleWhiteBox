import{r as C}from"./constants-RJ4jNr01.js";import{n as P,s as G,t as M}from"./settings-CN8mGin1.js";import{A as H,O as ae,d as g,h as ne,j as U,m as q,p as ie,u as le}from"./reasoning-capabilities-f5Ou4ox4.js";import{B as oe,H as re,N as L,_ as ce,a as de,g as ue,j as h,o as pe,r as F,x as be}from"./provider-resolution-VECDzA_v.js";import{t as ge}from"./preset-library-B1Pf-Pxz.js";import{t as E}from"./installation-BLy5Dyn5.js";function D(){return`<link rel="stylesheet" href="/${encodeURI(C)}/modules/agent-core/ui/web-settings.css">
    <div class="xb-assistant-web-settings"><label><span>${P.provider}</span>
        <select id="xb-assistant-web-provider">${M.map(({id:e,label:t})=>`<option value="${e}">${t}</option>`).join("")}</select>
    </label>${M.map(({id:e,label:t})=>`<label id="xb-assistant-${e}-key-wrap">
        <span>${t} ${P.key}</span>
        <div class="xb-assistant-inline-input">
            <input id="xb-assistant-${e}-api-key" type="password" autocomplete="off" />
            <button id="xb-assistant-toggle-${e}-key" type="button" class="secondary ghost">${P.show}</button>
        </div>
    </label>`).join("")}<div id="xb-assistant-exa-backend-note" class="xb-web-backend-note" hidden>
        <small>${P.exaBackend}</small>
        <button id="xb-assistant-exa-install-guide" class="xb-web-guide-button" type="button" aria-haspopup="dialog">${E.open}</button>
    </div>
    <dialog id="xb-assistant-exa-install-dialog" class="xb-web-install-dialog" aria-labelledby="xb-assistant-exa-install-title">
        <header><h3 id="xb-assistant-exa-install-title">${E.title}</h3>
            <button type="button" id="xb-assistant-exa-install-close" class="xb-web-guide-button" autofocus>${E.close}</button></header>
        <ol id="xb-assistant-exa-install-steps"></ol>
    </dialog></div>`}function Ce(e){const t=e.querySelector("#xb-assistant-exa-install-dialog");if(!t)return;const s=t.ownerDocument;e.querySelector("#xb-assistant-exa-install-steps").replaceChildren(...E.steps.map(a=>{const n=s.createElement("li");if(n.textContent=a.text,a.code){const i=s.createElement("code");i.textContent=a.code,n.append(i)}return n})),e.querySelector("#xb-assistant-exa-install-guide").addEventListener("click",()=>t.showModal()),e.querySelector("#xb-assistant-exa-install-close").addEventListener("click",()=>t.close())}function Re(e,t){return G({webProvider:e.querySelector("#xb-assistant-web-provider")?.value,...Object.fromEntries(M.map(({id:s})=>[`${s}ApiKey`,e.querySelector(`#xb-assistant-${s}-api-key`)?.value]))},t)}function Ne(e,t){const s=G(t),a=e.querySelector("#xb-assistant-web-provider");a&&(a.value=s.webProvider);const n=e.querySelector("#xb-assistant-exa-backend-note");n&&(n.hidden=s.webProvider!=="exa");const i=e.querySelector("#xb-assistant-exa-install-dialog");s.webProvider!=="exa"&&i?.open&&i.close();for(const{id:l}of M){const o=e.querySelector(`#xb-assistant-${l}-key-wrap`),d=e.querySelector(`#xb-assistant-${l}-api-key`);o&&(o.style.display=s.webProvider===l?"":"none"),d&&(d.value=s[`${l}ApiKey`])}}var u=e=>e==="main"?"xb-assistant":`xb-assistant-${e}`;function je(e,t,s="main"){const a=e.querySelector(`#${u(s)}-base-url-hint`);a&&(a.hidden=t!=="google"&&t!=="google-vertex")}function Be(e,t,s,a="main"){const n=u(a),i=e.querySelector(`#${n}-model-list-auth-wrap`),l=e.querySelector(`#${n}-model-list-auth`);if(i&&(i.style.display=re(t)?"":"none"),!l)return;const o=oe(t),d=o.some(r=>r.value===s)?o:[...o,{value:s,label:s}];l.replaceChildren(...d.map(r=>{const c=l.ownerDocument.createElement("option");return c.value=r.value,c.textContent=r.label,c})),l.value=s}var f=Object.freeze({title:"采样参数",temperature:"温度",defaults:"使用接口默认",enable:"启用",enabled:"已启用",disabled:"未启用"}),W=[{key:"temperature",label:f.temperature,min:0,max:2,step:.05,value:1},...ae];function me(e="main"){const t=u(e);return`${e==="main"?`<link rel="stylesheet" href="/${encodeURI(C)}/modules/agent-core/ui/sampling-settings.css">`:""}
    <details class="xb-sampling" data-sampling-scope="${e}">
        <summary><span class="xb-sampling-title">${f.title}</span><span class="xb-sampling-summary"></span><span class="xb-sampling-chevron" aria-hidden="true">⌄</span></summary>
        <div class="xb-sampling-fields">${W.map(s=>{const a=`${t}-${s.key}`,n=s.key==="temperature"?`${t}-send-temperature`:`${a}-enabled`;return`<div class="xb-sampling-row" data-sampling-key="${s.key}">
                <label class="xb-sampling-name" for="${a}">${s.label}</label>
                <input id="${a}" type="number" min="${s.min}" ${s.max===void 0?"":`max="${s.max}"`} step="${s.step===1?1:"any"}" inputmode="${s.step===1?"numeric":"decimal"}" required>
                <label class="xb-sampling-toggle" title="${f.enable}${s.label}"><input id="${n}" type="checkbox" role="switch" aria-label="${f.enable}${s.label}"><span aria-hidden="true"></span></label>
            </div>`}).join("")}</div>
    </details>`}function Ve(e,t,s,a="main"){const n=u(a),i=H(s);for(const l of U(t)){const o=e.querySelector(`#${n}-${l.key}`),d=e.querySelector(`#${n}-${l.key}-enabled`);if(!o||!d)continue;const r=o.value!==""&&o.validity?.valid!==!1?Number(o.value):i[l.key]?.value??l.value;!Object.hasOwn(i,l.key)&&!d.checked&&r===l.value||(i[l.key]={enabled:d.checked,value:r})}return i}function _(e){const t=[];for(const s of e.querySelectorAll("[data-sampling-key]")){if(s.hidden)continue;const a=s.querySelector('input[type="checkbox"]'),n=s.querySelector('input[type="number"]');n.disabled=!a.checked,s.dataset.enabled=String(a.checked),s.querySelector(".xb-sampling-toggle").title=a.checked?f.enabled:f.disabled,a.checked&&t.push(`${s.querySelector(".xb-sampling-name").textContent} ${n.value}`)}e.querySelector(".xb-sampling-summary").textContent=t.join(" · ")||f.defaults}function Fe(e,{provider:t,temperature:s,sendTemperature:a,sampling:n},i="main"){const l=e.querySelector(`[data-sampling-scope="${i}"]`);if(!l)return;const o=new Set(t==="google-vertex"?[]:["temperature",...U(t).map(r=>r.key)]);l.hidden=!o.size;const d=H(n);for(const r of W){const c=l.querySelector(`[data-sampling-key="${r.key}"]`);c.hidden=!o.has(r.key);const b=r.key==="temperature",x=c.querySelector('input[type="number"]');x.value=String(b?s??r.value:d[r.key]?.value??r.value),c.querySelector('input[type="checkbox"]').checked=b?a!==!1:d[r.key]?.enabled===!0,x.disabled=c.hidden||!c.querySelector('input[type="checkbox"]').checked}_(l)}function De(e,t,s){for(const a of e.querySelectorAll(`[data-sampling-scope="${s}"]`))a.addEventListener("input",()=>{_(a),t()}),a.addEventListener("change",()=>{_(a),t()})}function Ge(e){for(const t of e.querySelectorAll('.xb-sampling input[type="number"]'))if(!t.disabled&&t.validity?.valid===!1)return t.closest("details").open=!0,t.reportValidity(),!1;return!0}var S=new WeakMap;function ve(e="main"){const t=u(e);return`<div id="${t}-vertex" style="display:none">
        <label><span>${g.auth}</span><select id="${t}-vertex-authMode">${le.map(s=>`<option value="${s.value}">${s.label}</option>`).join("")}</select></label>
        <label data-vertex-standard><span>${g.account}</span><input id="${t}-vertex-serviceAccountJson" type="password" autocomplete="off" spellcheck="false" /></label>
        <label data-vertex-standard><span>${g.chooseFile}</span><input id="${t}-vertex-file" type="file" accept=".json,application/json" aria-describedby="${t}-vertex-import" /></label>
        <div id="${t}-vertex-import" class="xb-assistant-inline-status" role="status" hidden></div>
        <label data-vertex-standard><span>${g.project}</span><input id="${t}-vertex-projectId" type="text" placeholder="${g.projectPlaceholder}" spellcheck="false" /></label>
        <label data-vertex-standard><span>${g.location}</span><input id="${t}-vertex-location" type="text" spellcheck="false" /></label>
        <label><span>${g.streamArguments}</span><select id="${t}-vertex-streamFunctionCallArguments"><option value="true">${g.streamOn}</option><option value="false">${g.streamOff}</option></select></label>
    </div>`}function He(e,t,s="main"){const a=q(t),n=u(s);return q(Object.fromEntries(Object.entries(a).map(([i,l])=>[i,i==="streamFunctionCallArguments"?(e.querySelector(`#${n}-vertex-${i}`)?.value??String(l))!=="false":e.querySelector(`#${n}-vertex-${i}`)?.value??l])))}function $(e,t="",s="error"){const a=e.querySelector('[role="status"]');a.textContent=t,a.hidden=!t;for(const n of["loading","success","error"])a.classList.toggle(`is-${n}`,!!t&&s===n)}function Ue(e,t="main"){const s=e.querySelector(`#${u(t)}-vertex`);return S.has(s)?(s.querySelector('[role="status"]').scrollIntoView?.({block:"nearest"}),!0):!1}function We(e,t="main"){const s=e.querySelector(`#${u(t)}-vertex`);s?.querySelector('[role="status"].is-success')&&$(s)}function ze(e,t,s,a="main"){const n=u(a),i=q(s),l=t===ie,o=e.querySelector(`#${n}-vertex`);if(o){S.delete(o),$(o),o.style.display=l?"contents":"none";for(const[c,b]of Object.entries(i)){const x=e.querySelector(`#${n}-vertex-${c}`);x&&(x.value=b)}for(const c of o.querySelectorAll("[data-vertex-standard]"))c.style.display=i.authMode==="service-account"?"":"none"}const d=e.querySelector(`#${n}-base-url`)?.closest("label");d&&(d.style.display=l&&i.authMode!=="relay"?"none":"");const r=e.querySelector(`#${n}-api-key`)?.closest("label");r&&(r.style.display=l&&i.authMode==="service-account"?"none":"")}function Ye(e,t,{scope:s="main",onImportStart:a}={}){const n=u(s),i=e.querySelector(`#${n}-vertex`),l=e.querySelector(`#${n}-vertex-serviceAccountJson`);l.addEventListener("input",()=>{S.delete(i),$(i)});for(const o of Object.keys(q())){const d=["authMode","streamFunctionCallArguments"].includes(o)?"change":"input";e.querySelector(`#${n}-vertex-${o}`).addEventListener(d,()=>t(o))}e.querySelector(`#${n}-vertex-file`).addEventListener("change",async o=>{const d=o.currentTarget,r=d.files?.[0];if(!r)return;d.value="",S.set(i,r),$(i,g.reading,"loading"),a?.();let c;try{c=await r.text()}catch{c=null}if(!(!d.isConnected||S.get(i)!==r)){if(S.delete(i),c===null)return $(i,g.readFailed);try{ne(c)}catch(b){$(i,b.message);return}l.value=c,t("serviceAccountJson"),$(i,g.imported,"success")}})}function xe(){return L.map(({value:e,label:t})=>`<option value="${e}">${t}</option>`).join("")}function v(e=""){return String(e||"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;")}var $e="手动填写",fe="协议";function ye(e="前端直连"){return[{label:e,options:F.filter(t=>!t.directProvider)},{label:"酒馆后端",options:F.filter(t=>t.directProvider)}]}function Je(e){if(!e)return;const t=de(e.value),s=`${e.id}-hint`;let a=e.nextElementSibling?.id===s?e.nextElementSibling:null;if(!t){a?.remove(),e.removeAttribute("aria-describedby");return}a||(a=e.ownerDocument.createElement("small"),a.id=s,e.after(a),e.setAttribute("aria-describedby",s)),a.textContent=`酒馆后端的兼容性因版本而异。遇到 400 错误时，可试试直连「${pe(t)}」。`}function he(e,t){const s=`${u(e)}-provider`,a=ye(t).map(({label:n,options:i})=>`<optgroup label="${v(n)}">${i.map(l=>`<option value="${v(l.value)}">${v(l.label)}</option>`).join("")}</optgroup>`).join("");return`<label>
        <span>${fe}</span>
        <select id="${s}">${a}</select>
    </label>`}function Se(e="main"){const t=u(e);return`<label id="${t}-model-list-auth-wrap" style="display: none">
        <span>模型列表鉴权</span>
        <select id="${t}-model-list-auth"></select>
    </label>`}function ke(e="main"){const t=u(e);return`<label>
        <span>Base URL</span>
        <input id="${t}-base-url" type="text" aria-describedby="${t}-base-url-hint" />
        <small id="${t}-base-url-hint" hidden>填写服务地址，不要在末尾加 /v1；系统默认使用 /v1beta。</small>
    </label>`}function Ae(e,t,s=!1){const a=u(e);return`${ke(e)}
    <label>
        <span>API Key</span>
        <div class="xb-assistant-inline-input">
            <input id="${a}-api-key" type="password" />
            <button id="${a}-toggle-key" type="button" class="secondary ghost">显示</button>
        </div>
    </label>
    ${he(e,t)}
    ${Se(e)}
    <label>
        <span>Model</span>
        <input id="${a}-model" type="text" />
    </label>
    ${ve(e)}
    <div class="xb-assistant-inline-input xb-assistant-model-row">
        <label class="xb-assistant-grow">
            <span>已拉取模型</span>
            <select id="${a}-model-pulled">
                <option value="">${$e}</option>
            </select>
        </label>
        <button id="${a}-pull-models" type="button" class="secondary" ${s?"disabled":""}>拉取模型</button>
    </div>
    <div class="xb-assistant-inline-status" id="${a}-model-pull-status" aria-live="polite" hidden></div>
    <details class="xb-assistant-model-list-editor">
        <summary>编辑模型列表</summary>
        <label><span>每行一个模型</span><textarea id="${a}-saved-models" rows="5" spellcheck="false"></textarea></label>
    </details>
    <label>
        <span>最大输出 Token</span>
        <input id="${a}-max-tokens" type="number" min="1" step="1" inputmode="numeric" />
    </label>`}function we(e){const t=u(e);return`<label id="${t}-tool-mode-wrap"><span>Tool 调用格式</span><select id="${t}-tool-mode"></select></label>`}function k(e){return`<svg viewBox="0 0 24 24" aria-hidden="true">${{add:'<path d="M12 5v14" /><path d="M5 12h14" />',rename:'<path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />',save:'<path d="M5 21h14a1 1 0 0 0 1-1V7.5L16.5 4H5a1 1 0 0 0-1 1v15a1 1 0 0 0 1 1Z" /><path d="M8 21v-7h8v7" /><path d="M8 4v5h7" />',saving:'<path class="xb-assistant-save-spinner" d="M12 3a9 9 0 1 1-8.2 5.3" />',success:'<path d="M20 6 9 17l-5-5" />',error:'<path d="M18 6 6 18" /><path d="M6 6l12 12" />',delete:'<path d="M3 6h18" /><path d="M8 6V4h8v2" /><path d="M19 6l-1 14a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1L5 6" /><path d="M10 11v6" /><path d="M14 11v6" />'}[e]||""}</svg>`}function Pe({isBusy:e,saveIcon:t}){return`<div class="xb-assistant-preset-row is-list">
                <div class="preset-list-header">
                    <div class="preset-list-title">
                        <button id="xb-assistant-preset-collapse" type="button" class="preset-list-toggle" title="折叠 / 展开" aria-label="折叠预设列表" aria-expanded="true" aria-controls="xb-assistant-preset-list"><i class="fa-solid fa-chevron-down" aria-hidden="true"></i></button>
                        <span class="xb-assistant-preset-title" id="xb-assistant-preset-title">已存预设</span>
                    </div>
                    <input id="xb-assistant-preset-name" type="hidden" />
                    <div class="xb-assistant-preset-tools" aria-label="API 预设操作">
                        <button id="xb-assistant-new-preset" type="button" class="xb-assistant-text-button" title="新增预设" aria-label="新增预设" ${e?"disabled":""}>${k("add")}<span>新建</span></button>
                        ${t("xb-assistant")}
                    </div>
                </div>
                <div id="xb-assistant-preset-list" class="preset-list" role="list" aria-labelledby="xb-assistant-preset-title"></div>
            </div>`}function z(e={}){const t=String(e?.status||"idle");return t==="saving"?"saving":t==="success"?"success":t==="error"?"error":"save"}function Y(e={}){const t=String(e?.status||"idle");return t==="saving"?{className:"xb-assistant-save-button is-saving",title:"正在保存配置"}:t==="success"?{className:"xb-assistant-save-button is-success",title:"配置已保存"}:t==="error"?{className:"xb-assistant-save-button is-error",title:v(e?.error||"保存失败")}:{className:"xb-assistant-save-button",title:"保存配置"}}function Ee(e,t,{className:s="xb-assistant-icon-button",disabled:a=!1}={}){const n=Y(t);e.className=`${s} ${n.className}`,e.title=n.title,e.setAttribute("aria-label",n.title),e.setAttribute("aria-busy",String(t?.status==="saving")),e.toggleAttribute("disabled",a||t?.status==="saving"),e.innerHTML=k(z(t))}function Me(e,t){const s=e("preset-select");if(!s)return;const a=!!s.value;e("rename-preset").disabled=t||!a;const n=e("delete-preset"),i=a&&s.options.length===1;n.disabled=t||!a||i,n.title=i?ge.last:h.deletePreset}function Ke(e,t={}){if(!e?.querySelector)return;const{configSave:s={},inlineToastText:a="",isBusy:n=!1,configLoadError:i=""}=t,l=String(i||"").trim(),o=n||!!l||String(s?.status||"")==="saving";["#xb-assistant-save","#xb-assistant-delegate-save","#xb-assistant-logistics-save"].forEach(r=>{const c=e.querySelector(r);c&&Ee(c,s,{disabled:o})}),e.querySelector("[data-agent-execution]")?.toggleAttribute("disabled",n);for(const{value:r}of L){const c=b=>e.querySelector(`#${u(r)}-${b}`);for(const b of["preset-select","new-preset","pull-models"])c(b)?.toggleAttribute("disabled",n);Me(c,o)}const d=e.querySelector("#xb-assistant-toast");d&&(d.textContent=l||String(a||"")),e.querySelector("[data-xb-agent-config-fields]")?.toggleAttribute("disabled",!!l||s?.status==="saving")}function Xe(e={}){const{configSave:t={},runtimeText:s="",inlineToastText:a="",showInlineToast:n=!0,showAssistantPermissions:i=!0,showImageInput:l=!1,showDelegateSettings:o=!0,showLogisticsSettings:d=o,showWebSettings:r=!0,showRoleTabs:c=!0,activePage:b="main",delegatePresetHint:x="",isBusy:A=!1,configLoadError:J="",presetLayout:K="select",executionScope:y}=e,I=String(J||"").trim(),O=Y(t),X=A||I||String(t?.status||"")==="saving"?"disabled":"",w=d&&b==="logistics"?"logistics":o&&b==="delegate"?"delegate":"main",T=w==="main",R=w==="delegate",Z=i?`
            <label>
                <span>${v(ce)}</span>
                <select id="xb-assistant-permission-mode"></select>
            </label>`:"",Q=p=>l?`
            <label class="xb-assistant-checkbox-row">
                <span>${v(ue.label)}</span>
                <span class="xb-assistant-checkbox-control">
                    <input id="${u(p)}-model-image-input" type="checkbox" />
                </span>
            </label>`:"",N=(p,m="",se="")=>`
            ${Ae(p,e.directProviderLabel,A)}
            ${me(p)}
            ${m}
            ${we(p)}
            <label id="${u(p)}-responses-instruction-role-wrap" style="display: none">
                <span>系统提示词角色</span>
                <select id="${u(p)}-responses-instruction-role"></select>
                <small>如果中转不支持 developer，请选 system。</small>
            </label>
            ${Q(p)}
            ${se}
            <label>
                <span>Reasoning 模式</span>
                <select id="${u(p)}-reasoning-mode"></select>
                <small id="${u(p)}-reasoning-capability"></small>
            </label>
            <label id="${u(p)}-reasoning-effort-wrap">
                <span>思考强度</span>
                <select id="${u(p)}-reasoning-effort"></select>
            </label>
            <label id="${u(p)}-reasoning-budget-wrap">
                <span>思考 Token 预算</span>
                <input id="${u(p)}-reasoning-budget" type="number" step="1" inputmode="numeric" />
                <small>支持 -1 时表示由模型自动决定</small>
            </label>`,ee=c&&o&&!y?`
            <div class="xb-assistant-config-tabs" role="tablist" aria-label="API 配置分页">
                <button id="xb-assistant-config-tab-main" type="button" class="xb-assistant-config-tab ${T?"is-active":""}" data-config-page="main" role="tab" aria-selected="${T?"true":"false"}">${L[0].label}</button>
                <button id="xb-assistant-config-tab-delegate" type="button" class="xb-assistant-config-tab ${R?"is-active":""}" data-config-page="delegate" role="tab" aria-selected="${R?"true":"false"}">${L[1].label}</button>
                ${d?`<button id="xb-assistant-config-tab-logistics" type="button" class="xb-assistant-config-tab ${w==="logistics"?"is-active":""}" data-config-page="logistics" role="tab" aria-selected="${w==="logistics"}">${be}</button>`:""}
            </div>`:"",j=p=>`<button id="${p}-save" type="button" class="xb-assistant-icon-button ${O.className}" title="${O.title}" aria-label="${O.title}" ${X}>${k(z(t))}</button>`,B=p=>{const m=u(p);return`<div class="xb-assistant-preset-row">
            <select id="${m}-preset-select" class="xb-assistant-preset-field" aria-label="已存预设"></select>
            ${p==="main"?'<input id="xb-assistant-preset-name" type="hidden" />':""}
            <div class="xb-assistant-preset-tools" aria-label="API 预设操作">
                <button id="${m}-new-preset" type="button" class="xb-assistant-icon-button" title="新增预设" aria-label="新增预设" ${A?"disabled":""}>${k("add")}</button>
                <button id="${m}-rename-preset" type="button" class="xb-assistant-icon-button" title="重命名预设" aria-label="重命名预设" ${A?"disabled":""}>${k("rename")}</button>
                ${j(m)}
                <button id="${m}-delete-preset" type="button" class="xb-assistant-icon-button" title="${h.deletePreset}" aria-label="${h.deletePreset}" aria-haspopup="dialog" disabled>${k("delete")}</button>
            </div>
        </div>`},V=(p,m="")=>`
        <div class="xb-assistant-config-page" data-config-page-panel="${p}" ${w===p?"":"hidden"}>
            ${m?`<p class="xb-assistant-config-note">${v(m)}</p>`:""}
            ${B(p)}
            ${N(p)}
        </div>`,te=K==="list"?Pe({isBusy:A,saveIcon:j}):B("main");return`
        <section class="xb-assistant-config">
            <link rel="stylesheet" href="/${encodeURI(C)}/modules/agent-core/ui/preset-delete.css">
            <dialog class="xb-agent-preset-delete" aria-labelledby="xb-agent-preset-delete-title" aria-describedby="xb-agent-preset-delete-effect">
                <h2 id="xb-agent-preset-delete-title"></h2>
                <p id="xb-agent-preset-delete-effect"></p>
                <div>
                    <button type="button" value="cancel" autofocus>${h.cancel}</button>
                    <button type="button" value="delete">${h.remove}</button>
                </div>
            </dialog>
            <fieldset class="xb-assistant-config-fields" data-xb-agent-config-fields ${I||t?.status==="saving"?"disabled":""}>
            ${y?`<div class="xb-agent-execution">
                <label class="xb-agent-execution-choice"><span>${h.execution}</span><select data-agent-execution="${v(y)}">${xe()}</select></label>
                <small data-agent-execution-model aria-live="polite"></small>
            </div>`:""}
            ${ee}
            <div class="xb-assistant-config-page" data-config-page-panel="main" ${T?"":"hidden"}>
            ${te}
            ${N("main",r&&!y?D():"",Z)}
            </div>
            ${o?V("delegate",y||!c?"":x):""}
            ${d?V("logistics"):""}
            ${r&&y?D():""}
            <div class="xb-assistant-runtime" id="xb-assistant-runtime">${v(s)}</div>
            </fieldset>
            ${n?`<div class="xb-assistant-toast xb-assistant-toast-inline" id="xb-assistant-toast" aria-live="polite">${v(I||a)}</div>`:""}
        </section>
    `}export{Be as C,Ne as E,je as S,Re as T,De as _,k as a,Ge as b,Ee as c,Ye as d,ve as f,ze as g,He as h,Xe as i,Je as l,Ue as m,$e as n,ye as o,We as p,xe as r,Ke as s,fe as t,Me as u,Ve as v,Ce as w,u as x,Fe as y};
