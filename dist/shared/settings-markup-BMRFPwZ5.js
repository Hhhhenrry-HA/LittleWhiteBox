import{r as C}from"./constants-RJ4jNr01.js";import{i as j,n as S,s as R,t as k}from"./settings-DrQnNfNL.js";import{S as I,a as E,i as V,n as x,o as F,t as W,x as O,y as B}from"./vertex-config-1ty2Chil.js";import{N as D,b as H,j as K,u as v,x as U}from"./config-lZF8QTFt.js";import{a as G,o as z,r as P}from"./provider-resolution-BRT6mm2j.js";import{t as w}from"./installation-BLy5Dyn5.js";var b=e=>e==="main"?"xb-assistant":`xb-assistant-${e}`,A={show:"显示",hide:"隐藏"};function T(e=""){const t=e?e+"-":"";return`<div class="xb-assistant-inline-input">
        <input id="xb-assistant-${t}api-key" type="password" autocomplete="off" />
        <button id="xb-assistant-toggle-${t}key" type="button" class="secondary ghost">${A.show}</button>
    </div>`}function M(e,t){e.type=t?"text":"password",e.nextElementSibling.textContent=t?A.hide:A.show}function Y(e){e.nextElementSibling.addEventListener("click",()=>M(e,e.type==="password")),e.parentElement.addEventListener("focusout",t=>{e.parentElement.contains(t.relatedTarget)||M(e,!1)})}function J(e,t){e.value!==t&&(M(e,!1),e.value=t)}function Ae(e,t,s="main"){const a=e.querySelector(`#${b(s)}-base-url-hint`);a&&(a.hidden=t!=="google"&&t!=="google-vertex")}function Me(e,t,s,a="main"){const i=b(a),r=e.querySelector(`#${i}-model-list-auth-wrap`),n=e.querySelector(`#${i}-model-list-auth`);if(r&&(r.style.display=D(t)?"":"none"),!n)return;const o=K(t),c=o.some(l=>l.value===s)?o:[...o,{value:s,label:s}];n.replaceChildren(...c.map(l=>{const d=n.ownerDocument.createElement("option");return d.value=l.value,d.textContent=l.label,d})),n.value=s}function X(){return`<link rel="stylesheet" href="/${encodeURI(C)}/modules/agent-core/ui/web-settings.css">
    <div class="xb-assistant-web-settings"><label><span>${S.provider}</span>
        <select id="xb-assistant-web-provider">${k.map(({id:e,label:t})=>`<option value="${e}">${t}</option>`).join("")}</select>
    </label>${k.map(({id:e,label:t})=>`<label id="xb-assistant-${e}-key-wrap">
        <span>${t} ${S.key}</span>
        ${T(e)}
    </label>`).join("")}<div id="xb-assistant-exa-backend-note" class="xb-web-backend-note" hidden>
        <small>${S.exaBackend}</small>
        <button id="xb-assistant-exa-install-guide" class="xb-web-guide-button" type="button" aria-haspopup="dialog">${w.open}</button>
    </div>
    <dialog id="xb-assistant-exa-install-dialog" class="xb-web-install-dialog" aria-labelledby="xb-assistant-exa-install-title">
        <header><h3 id="xb-assistant-exa-install-title">${w.title}</h3>
            <button type="button" id="xb-assistant-exa-install-close" class="xb-web-guide-button" autofocus>${w.close}</button></header>
        <ol id="xb-assistant-exa-install-steps"></ol>
    </dialog></div>
    <button type="button" id="xb-assistant-save-web">${v.saveWeb}</button>`}function qe(e,{getSaved:t,getDraft:s,isPending:a,onEdit:i,save:r}){const n=e.querySelector("[data-web-services]");if(!n)return;const o=l=>n.querySelector("#xb-assistant-"+l);Z(n),n.matches("details")&&n.addEventListener("toggle",()=>{t()&&(s().webOpen=n.open)});function c(l,d){const p=s();d===t()[l]&&!a(l)?delete p.webChanges[l]:p.webChanges[l]=d,p.webOpen=!0,i()}o("web-provider").addEventListener("change",()=>{c("webProvider",o("web-provider").value),Q(n,t(),s().webChanges)});for(const{id:l}of k)o(l+"-api-key").addEventListener("input",d=>c(l+"ApiKey",j(d.target.value))),Y(o(l+"-api-key"));o("save-web").addEventListener("click",()=>r({...s().webChanges}))}function Z(e){const t=e.querySelector("#xb-assistant-exa-install-dialog");if(!t)return;const s=t.ownerDocument;e.querySelector("#xb-assistant-exa-install-steps").replaceChildren(...w.steps.map(a=>{const i=s.createElement("li");if(i.textContent=a.text,a.code){const r=s.createElement("code");r.textContent=a.code,i.append(r)}return i})),e.querySelector("#xb-assistant-exa-install-guide").addEventListener("click",()=>t.showModal()),e.querySelector("#xb-assistant-exa-install-close").addEventListener("click",()=>t.close())}function Q(e,t,s){const a=R(s,t),i=e.querySelector("#xb-assistant-web-provider");i&&(i.value=a.webProvider);const r=e.querySelector("#xb-assistant-exa-backend-note");r&&(r.hidden=a.webProvider!=="exa");const n=e.querySelector("#xb-assistant-exa-install-dialog");a.webProvider!=="exa"&&n?.open&&n.close();for(const{id:o}of k){const c=e.querySelector(`#xb-assistant-${o}-key-wrap`),l=e.querySelector(`#xb-assistant-${o}-api-key`);c&&(c.style.display=a.webProvider===o?"":"none"),l&&J(l,a[`${o}ApiKey`])}}var $=Object.freeze({title:"采样参数",temperature:"温度",defaults:"使用接口默认",enable:"启用",enabled:"已启用",disabled:"未启用"}),_=[{key:"temperature",label:$.temperature,min:0,max:2,step:.05,value:1},...B];function ee(e="main"){const t=b(e);return`${e==="main"?`<link rel="stylesheet" href="/${encodeURI(C)}/modules/agent-core/ui/sampling-settings.css">`:""}
    <details class="xb-sampling" data-sampling-scope="${e}">
        <summary><span class="xb-sampling-title">${$.title}</span><span class="xb-sampling-summary"></span><span class="xb-sampling-chevron" aria-hidden="true">⌄</span></summary>
        <div class="xb-sampling-fields">${_.map(s=>{const a=`${t}-${s.key}`,i=s.key==="temperature"?`${t}-send-temperature`:`${a}-enabled`;return`<div class="xb-sampling-row" data-sampling-key="${s.key}">
                <label class="xb-sampling-name" for="${a}">${s.label}</label>
                <input id="${a}" type="number" min="${s.min}" ${s.max===void 0?"":`max="${s.max}"`} step="${s.step===1?1:"any"}" inputmode="${s.step===1?"numeric":"decimal"}" required>
                <label class="xb-sampling-toggle" title="${$.enable}${s.label}"><input id="${i}" type="checkbox" role="switch" aria-label="${$.enable}${s.label}"><span aria-hidden="true"></span></label>
            </div>`}).join("")}</div>
    </details>`}function Ce(e,t,s,a="main"){const i=b(a),r=O(s);for(const n of I(t)){const o=e.querySelector(`#${i}-${n.key}`),c=e.querySelector(`#${i}-${n.key}-enabled`);if(!o||!c)continue;const l=o.value!==""&&o.validity?.valid!==!1?Number(o.value):r[n.key]?.value??n.value;!Object.hasOwn(r,n.key)&&!c.checked&&l===n.value||(r[n.key]={enabled:c.checked,value:l})}return r}function q(e){const t=[];for(const s of e.querySelectorAll("[data-sampling-key]")){if(s.hidden)continue;const a=s.querySelector('input[type="checkbox"]'),i=s.querySelector('input[type="number"]');i.disabled=!a.checked,s.dataset.enabled=String(a.checked),s.querySelector(".xb-sampling-toggle").title=a.checked?$.enabled:$.disabled,a.checked&&t.push(`${s.querySelector(".xb-sampling-name").textContent} ${i.value}`)}e.querySelector(".xb-sampling-summary").textContent=t.join(" · ")||$.defaults}function Le(e,{provider:t,temperature:s,sendTemperature:a,sampling:i},r="main"){const n=e.querySelector(`[data-sampling-scope="${r}"]`);if(!n)return;const o=new Set(t==="google-vertex"?[]:["temperature",...I(t).map(l=>l.key)]);n.hidden=!o.size;const c=O(i);for(const l of _){const d=n.querySelector(`[data-sampling-key="${l.key}"]`);d.hidden=!o.has(l.key);const p=l.key==="temperature",u=d.querySelector('input[type="number"]');u.value=String(p?s??l.value:c[l.key]?.value??l.value),d.querySelector('input[type="checkbox"]').checked=p?a!==!1:c[l.key]?.enabled===!0,u.disabled=d.hidden||!d.querySelector('input[type="checkbox"]').checked}q(n)}function Pe(e,t,s){for(const a of e.querySelectorAll(`[data-sampling-scope="${s}"]`))a.addEventListener("input",()=>{q(a),t()}),a.addEventListener("change",()=>{q(a),t()})}function Ie(e){for(const t of e.querySelectorAll('.xb-sampling input[type="number"]'))if(!t.disabled&&t.validity?.valid===!1)return t.closest("details").open=!0,t.reportValidity(),!1;return!0}var g=new WeakMap;function te(e="main"){const t=b(e);return`<div id="${t}-vertex" style="display:none">
        <label><span>${x.auth}</span><select id="${t}-vertex-authMode">${W.map(s=>`<option value="${s.value}">${s.label}</option>`).join("")}</select></label>
        <label data-vertex-standard><span>${x.account}</span><input id="${t}-vertex-serviceAccountJson" type="password" autocomplete="off" spellcheck="false" /></label>
        <label data-vertex-standard><span>${x.chooseFile}</span><input id="${t}-vertex-file" type="file" accept=".json,application/json" aria-describedby="${t}-vertex-import" /></label>
        <div id="${t}-vertex-import" class="xb-assistant-inline-status" role="status" hidden></div>
        <label data-vertex-standard><span>${x.project}</span><input id="${t}-vertex-projectId" type="text" placeholder="${x.projectPlaceholder}" spellcheck="false" /></label>
        <label data-vertex-standard><span>${x.location}</span><input id="${t}-vertex-location" type="text" spellcheck="false" /></label>
        <label><span>${x.streamArguments}</span><select id="${t}-vertex-streamFunctionCallArguments"><option value="true">${x.streamOn}</option><option value="false">${x.streamOff}</option></select></label>
    </div>`}function Oe(e,t,s="main"){const a=E(t),i=b(s);return E(Object.fromEntries(Object.entries(a).map(([r,n])=>[r,r==="streamFunctionCallArguments"?(e.querySelector(`#${i}-vertex-${r}`)?.value??String(n))!=="false":e.querySelector(`#${i}-vertex-${r}`)?.value??n])))}function f(e,t="",s="error"){const a=e.querySelector('[role="status"]');a.textContent=t,a.hidden=!t;for(const i of["loading","success","error"])a.classList.toggle(`is-${i}`,!!t&&s===i)}function se(e){return g.has(e)}function Te(e,t="main",s){const a=e.querySelector(`#${b(t)}-vertex`);return se(s??a)?(a.querySelector('[role="status"]').scrollIntoView?.({block:"nearest"}),!0):!1}function _e(e,t="main"){const s=e.querySelector(`#${b(t)}-vertex`);s?.querySelector('[role="status"].is-success')&&f(s)}function Ne(e,t,s,a="main",i){const r=b(a),n=E(s),o=t===V,c=e.querySelector(`#${r}-vertex`);if(c){const p=g.get(i);p&&o&&n.authMode==="service-account"?(p.section=c,f(c,x.reading,"loading")):(g.delete(i??c),f(c)),c.style.display=o?"contents":"none";for(const[u,m]of Object.entries(n)){const h=e.querySelector(`#${r}-vertex-${u}`);h&&(h.value=m)}for(const u of c.querySelectorAll("[data-vertex-standard]"))u.style.display=n.authMode==="service-account"?"":"none"}const l=e.querySelector(`#${r}-base-url`)?.closest("label");l&&(l.style.display=o&&n.authMode!=="relay"?"none":"");const d=e.querySelector(`#${r}-api-key`)?.closest("label");d&&(d.style.display=o&&n.authMode==="service-account"?"none":"")}function je(e,t,{scope:s="main",onImportStart:a,getOwner:i}={}){const r=b(s),n=e.querySelector(`#${r}-vertex`);e.querySelector(`#${r}-vertex-serviceAccountJson`).addEventListener("input",()=>{g.delete(i?.()??n),f(n)});for(const o of Object.keys(E())){const c=["authMode","streamFunctionCallArguments"].includes(o)?"change":"input";e.querySelector(`#${r}-vertex-${o}`).addEventListener(c,()=>t(o))}e.querySelector(`#${r}-vertex-file`).addEventListener("change",async o=>{const c=o.currentTarget,l=c.files?.[0];if(!l)return;c.value="";const d=i?.()??n,p={section:n};g.set(d,p),f(n,x.reading,"loading"),a?.();let u;try{u=await l.text()}catch{u=null}if(g.get(d)!==p)return;g.delete(d);const m=p.section;if(!m.isConnected)return;if(u===null)return f(m,x.readFailed);try{F(u)}catch(N){f(m,N.message);return}const h=m.querySelector(`#${r}-vertex-serviceAccountJson`);h.value=u,h.dispatchEvent(new m.ownerDocument.defaultView.Event("input",{bubbles:!0})),f(m,x.imported,"success")})}function y(e=""){return String(e||"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;")}var ae="协议",ne=[64e3,128e3,256e3,512e3,1e6];function Re(e){const t=e.querySelector("#xb-assistant-context-window").value;for(const s of e.querySelectorAll("[data-window-size]"))s.setAttribute("aria-pressed",String(t===s.dataset.windowSize))}function Ve(e,t){e("service-footer").hidden=!!t.editing||!t.edited;const{models:s}=t.service,a=e("service-models"),i=a.ownerDocument,r=!!e("remove-model");e("model-count").textContent=s.length?"已添加模型 · "+s.length:v.empty,e("undo-model").hidden=!t.removed,a.replaceChildren(...s.map(n=>{const o=i.createElement("div"),c=n.displayName||n.model,l=i.createElement("button");l.type="button",l.dataset.editModel=n.id,l.setAttribute("aria-label","编辑 "+c);const d=i.createElement("span");if(d.textContent=c,n.displayName){const m=i.createElement("small");m.textContent=n.model,d.append(m)}if(l.append(d),o.append(l),r)return o;const p=i.createElement("span");p.textContent="编辑",l.append(p);const u=i.createElement("button");return u.type="button",u.dataset.deleteModel=n.id,u.title="删除 "+c,u.setAttribute("aria-label",u.title),u.innerHTML=L("delete"),o.append(u),o}))}function ie(e){return e%1e6===0?e/1e6+"M":e%1e3===0?e/1e3+"K":String(e)}function le(e="前端直连"){return[{label:e,options:P.filter(t=>!t.directProvider)},{label:"酒馆后端",options:P.filter(t=>t.directProvider)}]}function Fe(e){if(!e)return;const t=G(e.value),s=`${e.id}-hint`;let a=e.nextElementSibling?.id===s?e.nextElementSibling:null;if(!t){a?.remove(),e.removeAttribute("aria-describedby");return}a||(a=e.ownerDocument.createElement("small"),a.id=s,e.after(a),e.setAttribute("aria-describedby",s)),a.textContent=`酒馆后端的兼容性因版本而异。遇到 400 错误时，可试试直连「${z(t)}」。`}function oe(e,t){const s=`${b(e)}-provider`,a=le(t).map(({label:i,options:r})=>`<optgroup label="${y(i)}">${r.map(n=>`<option value="${y(n.value)}">${y(n.label)}</option>`).join("")}</optgroup>`).join("");return`<label>
        <span>${ae}</span>
        <select id="${s}">${a}</select>
    </label>`}function re(e="main"){const t=b(e);return`<label id="${t}-model-list-auth-wrap" style="display: none">
        <span>获取列表时的验证方式</span>
        <select id="${t}-model-list-auth"></select>
    </label>`}function ce(e="main"){const t=b(e);return`<label>
        <span>Base URL</span>
        <input id="${t}-base-url" type="text" aria-describedby="${t}-base-url-hint" />
        <small id="${t}-base-url-hint" hidden>填写服务地址，不要在末尾加 /v1；系统默认使用 /v1beta。</small>
    </label>`}function de(e){const t=b(e);return`<label id="${t}-tool-mode-wrap"><span>Tool 调用格式</span><select id="${t}-tool-mode"></select></label>`}function L(e){return`<svg viewBox="0 0 24 24" aria-hidden="true">${{add:'<path d="M12 5v14" /><path d="M5 12h14" />',rename:'<path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />',save:'<path d="M5 21h14a1 1 0 0 0 1-1V7.5L16.5 4H5a1 1 0 0 0-1 1v15a1 1 0 0 0 1 1Z" /><path d="M8 21v-7h8v7" /><path d="M8 4v5h7" />',saving:'<path class="xb-assistant-save-spinner" d="M12 3a9 9 0 1 1-8.2 5.3" />',success:'<path d="M20 6 9 17l-5-5" />',error:'<path d="M18 6 6 18" /><path d="M6 6l12 12" />',delete:'<path d="M3 6h18" /><path d="M8 6V4h8v2" /><path d="M19 6l-1 14a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1L5 6" /><path d="M10 11v6" /><path d="M14 11v6" />'}[e]||""}</svg>`}function ue(e={}){const t=String(e?.status||"idle");return t==="saving"?"saving":t==="success"?"success":t==="error"?"error":"save"}function be(e={}){const t=String(e?.status||"idle");return t==="saving"?{className:"xb-assistant-save-button is-saving",title:"正在保存配置"}:t==="success"?{className:"xb-assistant-save-button is-success",title:"配置已保存"}:t==="error"?{className:"xb-assistant-save-button is-error",title:y(e?.error||"保存失败")}:{className:"xb-assistant-save-button",title:"保存配置"}}function pe(e,t,{className:s="xb-assistant-icon-button",disabled:a=!1}={}){const i=be(t);e.className=`${s} ${i.className}`,e.title=i.title,e.setAttribute("aria-label",t?.status==="error"&&e.dataset.retry?e.dataset.retry:i.title),e.setAttribute("aria-busy",String(t?.status==="saving")),e.toggleAttribute("disabled",a||t?.status==="saving"),e.innerHTML=L(ue(t))}function We(e,t={}){if(!e?.querySelector)return;const{configSave:s={},inlineToastText:a="",isBusy:i=!1,configLoadError:r=""}=t,n=String(r||"").trim(),o=i||!!n||String(s?.status||"")==="saving",c=s.retry?null:e.querySelector("[data-xb-agent-config-fields]")?.dataset.saveTarget,l=e.querySelector("#xb-assistant-save");l&&pe(l,c==="service"&&s.status!=="success"?s:{},{disabled:o});const d=e.querySelector("#xb-assistant-save-web");if(d){const u=c==="web"?s.status:"idle";d.textContent=u==="saving"?v.savingWeb:u==="success"?v.savedWeb:v.saveWeb}const p=e.querySelector(".xb-assistant-toast-inline");p&&(p.textContent=n||String(a||""));for(const u of e.querySelectorAll("[data-xb-agent-config-fields], [data-xb-agent-config-action]"))u.toggleAttribute("disabled",o)}function me(){return`<link rel="stylesheet" href="/${encodeURI(C)}/modules/agent-core/ui/model-services.css">`}function ve(e){const t="main";return`
        <label><span>供应商名称</span><input id="xb-assistant-service-name" aria-describedby="xb-assistant-service-name-error" autocomplete="off" /></label>
        <small id="xb-assistant-service-name-error" role="alert" hidden></small>
        ${oe(t,e)}
        ${ce(t)}
        <label>
            <span>API Key</span>
            ${T()}
        </label>
        ${te(t)}
        ${re(t)}`}function xe(){return`
        <div class="xb-service-actions xb-model-add-actions">
            <button type="button" id="xb-assistant-pull-models">${v.fetchModels}</button>
            <button type="button" id="xb-assistant-add-model">${v.addModel}</button>
        </div>`}function fe({allowRemoval:e=!1}={}){const t="main",s=b(t),a=`
            <label class="xb-assistant-checkbox-row">
                <span>${y(H.label)}</span>
                <span class="xb-assistant-checkbox-control">
                    <input id="${s}-model-image-input" type="checkbox" />
                </span>
            </label>`;return`
        <label><span>模型 ID</span><input id="xb-assistant-model" aria-describedby="xb-assistant-model-error" autocomplete="off" /></label>
        <small id="xb-assistant-model-error" role="alert" hidden></small>
        <label><span>显示名称</span><input id="xb-assistant-display-name" placeholder="默认使用模型 ID" /></label>
        <div class="xb-service-grid" id="xb-assistant-model-options">
            <label><span>上下文窗口（Token）</span><input id="xb-assistant-context-window" type="number" min="1" step="1" inputmode="numeric" required /></label>
            <div class="xb-window-sizes">${ne.map(i=>`<button type="button" data-window-size="${i}">${ie(i)}</button>`).join("")}</div>
            <label>
                <span>最大输出 Token</span>
                <input id="${s}-max-tokens" type="number" min="1" step="1" inputmode="numeric" required />
            </label>
            ${a}
            ${de(t)}
            <label id="${b(t)}-responses-instruction-role-wrap" style="display: none">
                <span>系统提示词角色</span>
                <select id="${b(t)}-responses-instruction-role"></select>
                <small>如果中转不支持 developer，请选 system。</small>
            </label>
            <label>
                <span id="${b(t)}-reasoning-label"></span>
                <select id="${b(t)}-reasoning-mode"></select>
                <small id="${b(t)}-reasoning-capability"></small>
            </label>
            <label id="${b(t)}-reasoning-budget-wrap">
                <span>思考 Token 预算</span>
                <input id="${b(t)}-reasoning-budget" type="number" step="1" inputmode="numeric" />
                <small>支持 -1 时表示由模型自动决定</small>
            </label>
            ${ee(t)}
        </div>
        ${e?`<button type="button" id="xb-assistant-remove-model" hidden>${v.deleteModel}</button>`:""}
        <div class="xb-model-footer"><button type="button" id="xb-assistant-apply-model"></button></div>`}function ye({inlineErrors:e=!1}={}){return`
        <div id="xb-assistant-service-footer" class="xb-model-footer">
            <button type="button" id="xb-assistant-undo-model" hidden>撤销删除</button>
            <button type="button" id="xb-assistant-save" class="xb-assistant-icon-button xb-assistant-save-button" ${e?'data-retry="重新保存"':""} aria-label="保存配置" title="保存配置">${L("save")}</button>
        </div>`}function Be(e={}){const{executionScope:t,showInlineToast:s=!0,showAssistantPermissions:a=!1,showWebSettings:i=!0,configSave:r={},configLoadError:n="",inlineToastText:o="",isBusy:c=!1}=e,l=e.scopes??[t||"assistantChat"],d=String(n||"").trim(),p=d||c||r.status==="saving"?"disabled":"",u=a?`
            <label>
                <span>${y(U)}</span>
                <select id="xb-assistant-permission-mode"></select>
            </label>`:"";return`<section class="xb-assistant-config">
        ${me()}
        <fieldset class="xb-assistant-config-fields" data-xb-agent-config-fields ${p}>
        <div class="xb-model-services">
            ${l.map(m=>`<div class="xb-model-line"><span>${v[m]||v.execution}</span><button type="button" data-model-scope="${y(m)}"></button></div>`).join("")}
            <details data-services>
                <summary>${v.services}</summary>
                <div class="xb-assistant-config-page" data-config-page-panel="main">
                    <div id="xb-assistant-service-overview" class="xb-service-grid">
                        <div class="xb-service-actions">
                            <select id="xb-assistant-service" aria-label="供应商"></select>
                            <button type="button" id="xb-assistant-add-service">${v.addService}</button>
                        </div>
                        <details id="xb-assistant-connection">
                            <summary><span id="xb-assistant-connection-label"></span><span>${v.connection}</span></summary>
                            <div class="xb-service-grid">
                                ${ve(e.directProviderLabel)}
                                <button type="button" id="xb-assistant-delete-service">${v.deleteService}</button>
                            </div>
                        </details>
                        ${xe()}
                        <strong id="xb-assistant-model-count"></strong>
                        <div id="xb-assistant-service-models"></div>
                    </div>
                    <div id="xb-assistant-model-editor" class="xb-service-grid" hidden>
                        <div class="xb-model-list-head">
                            <strong id="xb-assistant-editor-title"></strong>
                            <button type="button" id="xb-assistant-cancel-model">取消</button>
                        </div>
                        ${fe()}
                    </div>
                    ${ye()}
                </div>
            </details>
            ${i?`<details data-web-services><summary>${S.title}</summary>
                ${X()}
            </details>`:""}
            ${u}
        </div>
            </fieldset>
            ${s?`<div class="xb-assistant-toast xb-assistant-toast-inline" id="xb-assistant-toast" aria-live="polite">${y(d||o)}</div>`:""}
        </section>
    `}export{J as A,Le as C,Q as D,X as E,Me as M,Y as O,Ce as S,qe as T,Te as _,L as a,Ne as b,me as c,Fe as d,Ve as f,_e as g,te as h,fe as i,Ae as j,b as k,We as l,je as m,Be as n,ye as o,Re as p,ve as r,le as s,xe as t,pe as u,se as v,Ie as w,Pe as x,Oe as y};
