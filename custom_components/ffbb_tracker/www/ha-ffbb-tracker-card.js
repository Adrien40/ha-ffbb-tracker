var dt=globalThis,pt=dt.ShadowRoot&&(dt.ShadyCSS===void 0||dt.ShadyCSS.nativeShadow)&&"adoptedStyleSheets"in Document.prototype&&"replace"in CSSStyleSheet.prototype,Pt=Symbol(),ja=new WeakMap,Oe=class{constructor(e,t,o){if(this._$cssResult$=!0,o!==Pt)throw Error("CSSResult is not constructable. Use `unsafeCSS` or `css` instead.");this.cssText=e,this.t=t}get styleSheet(){let e=this.o,t=this.t;if(pt&&e===void 0){let o=t!==void 0&&t.length===1;o&&(e=ja.get(t)),e===void 0&&((this.o=e=new CSSStyleSheet).replaceSync(this.cssText),o&&ja.set(t,e))}return e}toString(){return this.cssText}},Va=a=>new Oe(typeof a=="string"?a:a+"",void 0,Pt),te=(a,...e)=>{let t=a.length===1?a[0]:e.reduce((o,n,s)=>o+(i=>{if(i._$cssResult$===!0)return i.cssText;if(typeof i=="number")return i;throw Error("Value passed to 'css' function must be a 'css' function result: "+i+". Use 'unsafeCSS' to pass non-literal values, but take care to ensure page security.")})(n)+a[s+1],a[0]);return new Oe(t,a,Pt)},Ha=(a,e)=>{if(pt)a.adoptedStyleSheets=e.map(t=>t instanceof CSSStyleSheet?t:t.styleSheet);else for(let t of e){let o=document.createElement("style"),n=dt.litNonce;n!==void 0&&o.setAttribute("nonce",n),o.textContent=t.cssText,a.appendChild(o)}},Ft=pt?a=>a:a=>a instanceof CSSStyleSheet?(e=>{let t="";for(let o of e.cssRules)t+=o.cssText;return Va(t)})(a):a;var{is:Tn,defineProperty:Mn,getOwnPropertyDescriptor:Dn,getOwnPropertyNames:Nn,getOwnPropertySymbols:Rn,getPrototypeOf:In}=Object,se=globalThis,Ga=se.trustedTypes,zn=Ga?Ga.emptyScript:"",Pn=se.reactiveElementPolyfillSupport,Be=(a,e)=>a,Ot={toAttribute(a,e){switch(e){case Boolean:a=a?zn:null;break;case Object:case Array:a=a==null?a:JSON.stringify(a)}return a},fromAttribute(a,e){let t=a;switch(e){case Boolean:t=a!==null;break;case Number:t=a===null?null:Number(a);break;case Object:case Array:try{t=JSON.parse(a)}catch{t=null}}return t}},Ka=(a,e)=>!Tn(a,e),qa={attribute:!0,type:String,converter:Ot,reflect:!1,useDefault:!1,hasChanged:Ka};Symbol.metadata??(Symbol.metadata=Symbol("metadata")),se.litPropertyMetadata??(se.litPropertyMetadata=new WeakMap);var ae=class extends HTMLElement{static addInitializer(e){this._$Ei(),(this.l??(this.l=[])).push(e)}static get observedAttributes(){return this.finalize(),this._$Eh&&[...this._$Eh.keys()]}static createProperty(e,t=qa){if(t.state&&(t.attribute=!1),this._$Ei(),this.prototype.hasOwnProperty(e)&&((t=Object.create(t)).wrapped=!0),this.elementProperties.set(e,t),!t.noAccessor){let o=Symbol(),n=this.getPropertyDescriptor(e,o,t);n!==void 0&&Mn(this.prototype,e,n)}}static getPropertyDescriptor(e,t,o){let{get:n,set:s}=Dn(this.prototype,e)??{get(){return this[t]},set(i){this[t]=i}};return{get:n,set(i){let c=n?.call(this);s?.call(this,i),this.requestUpdate(e,c,o)},configurable:!0,enumerable:!0}}static getPropertyOptions(e){return this.elementProperties.get(e)??qa}static _$Ei(){if(this.hasOwnProperty(Be("elementProperties")))return;let e=In(this);e.finalize(),e.l!==void 0&&(this.l=[...e.l]),this.elementProperties=new Map(e.elementProperties)}static finalize(){if(this.hasOwnProperty(Be("finalized")))return;if(this.finalized=!0,this._$Ei(),this.hasOwnProperty(Be("properties"))){let t=this.properties,o=[...Nn(t),...Rn(t)];for(let n of o)this.createProperty(n,t[n])}let e=this[Symbol.metadata];if(e!==null){let t=litPropertyMetadata.get(e);if(t!==void 0)for(let[o,n]of t)this.elementProperties.set(o,n)}this._$Eh=new Map;for(let[t,o]of this.elementProperties){let n=this._$Eu(t,o);n!==void 0&&this._$Eh.set(n,t)}this.elementStyles=this.finalizeStyles(this.styles)}static finalizeStyles(e){let t=[];if(Array.isArray(e)){let o=new Set(e.flat(1/0).reverse());for(let n of o)t.unshift(Ft(n))}else e!==void 0&&t.push(Ft(e));return t}static _$Eu(e,t){let o=t.attribute;return o===!1?void 0:typeof o=="string"?o:typeof e=="string"?e.toLowerCase():void 0}constructor(){super(),this._$Ep=void 0,this.isUpdatePending=!1,this.hasUpdated=!1,this._$Em=null,this._$Ev()}_$Ev(){this._$ES=new Promise(e=>this.enableUpdating=e),this._$AL=new Map,this._$E_(),this.requestUpdate(),this.constructor.l?.forEach(e=>e(this))}addController(e){(this._$EO??(this._$EO=new Set)).add(e),this.renderRoot!==void 0&&this.isConnected&&e.hostConnected?.()}removeController(e){this._$EO?.delete(e)}_$E_(){let e=new Map,t=this.constructor.elementProperties;for(let o of t.keys())this.hasOwnProperty(o)&&(e.set(o,this[o]),delete this[o]);e.size>0&&(this._$Ep=e)}createRenderRoot(){let e=this.shadowRoot??this.attachShadow(this.constructor.shadowRootOptions);return Ha(e,this.constructor.elementStyles),e}connectedCallback(){this.renderRoot??(this.renderRoot=this.createRenderRoot()),this.enableUpdating(!0),this._$EO?.forEach(e=>e.hostConnected?.())}enableUpdating(e){}disconnectedCallback(){this._$EO?.forEach(e=>e.hostDisconnected?.())}attributeChangedCallback(e,t,o){this._$AK(e,o)}_$ET(e,t){let o=this.constructor.elementProperties.get(e),n=this.constructor._$Eu(e,o);if(n!==void 0&&o.reflect===!0){let s=(o.converter?.toAttribute!==void 0?o.converter:Ot).toAttribute(t,o.type);this._$Em=e,s==null?this.removeAttribute(n):this.setAttribute(n,s),this._$Em=null}}_$AK(e,t){let o=this.constructor,n=o._$Eh.get(e);if(n!==void 0&&this._$Em!==n){let s=o.getPropertyOptions(n),i=typeof s.converter=="function"?{fromAttribute:s.converter}:s.converter?.fromAttribute!==void 0?s.converter:Ot;this._$Em=n;let c=i.fromAttribute(t,s.type);this[n]=c??this._$Ej?.get(n)??c,this._$Em=null}}requestUpdate(e,t,o,n=!1,s){if(e!==void 0){let i=this.constructor;if(n===!1&&(s=this[e]),o??(o=i.getPropertyOptions(e)),!((o.hasChanged??Ka)(s,t)||o.useDefault&&o.reflect&&s===this._$Ej?.get(e)&&!this.hasAttribute(i._$Eu(e,o))))return;this.C(e,t,o)}this.isUpdatePending===!1&&(this._$ES=this._$EP())}C(e,t,{useDefault:o,reflect:n,wrapped:s},i){o&&!(this._$Ej??(this._$Ej=new Map)).has(e)&&(this._$Ej.set(e,i??t??this[e]),s!==!0||i!==void 0)||(this._$AL.has(e)||(this.hasUpdated||o||(t=void 0),this._$AL.set(e,t)),n===!0&&this._$Em!==e&&(this._$Eq??(this._$Eq=new Set)).add(e))}async _$EP(){this.isUpdatePending=!0;try{await this._$ES}catch(t){Promise.reject(t)}let e=this.scheduleUpdate();return e!=null&&await e,!this.isUpdatePending}scheduleUpdate(){return this.performUpdate()}performUpdate(){if(!this.isUpdatePending)return;if(!this.hasUpdated){if(this.renderRoot??(this.renderRoot=this.createRenderRoot()),this._$Ep){for(let[n,s]of this._$Ep)this[n]=s;this._$Ep=void 0}let o=this.constructor.elementProperties;if(o.size>0)for(let[n,s]of o){let{wrapped:i}=s,c=this[n];i!==!0||this._$AL.has(n)||c===void 0||this.C(n,void 0,s,c)}}let e=!1,t=this._$AL;try{e=this.shouldUpdate(t),e?(this.willUpdate(t),this._$EO?.forEach(o=>o.hostUpdate?.()),this.update(t)):this._$EM()}catch(o){throw e=!1,this._$EM(),o}e&&this._$AE(t)}willUpdate(e){}_$AE(e){this._$EO?.forEach(t=>t.hostUpdated?.()),this.hasUpdated||(this.hasUpdated=!0,this.firstUpdated(e)),this.updated(e)}_$EM(){this._$AL=new Map,this.isUpdatePending=!1}get updateComplete(){return this.getUpdateComplete()}getUpdateComplete(){return this._$ES}shouldUpdate(e){return!0}update(e){this._$Eq&&(this._$Eq=this._$Eq.forEach(t=>this._$ET(t,this[t]))),this._$EM()}updated(e){}firstUpdated(e){}};ae.elementStyles=[],ae.shadowRootOptions={mode:"open"},ae[Be("elementProperties")]=new Map,ae[Be("finalized")]=new Map,Pn?.({ReactiveElement:ae}),(se.reactiveElementVersions??(se.reactiveElementVersions=[])).push("2.1.2");var je=globalThis,Wa=a=>a,ht=je.trustedTypes,Ya=ht?ht.createPolicy("lit-html",{createHTML:a=>a}):void 0,to="$lit$",ie=`lit$${Math.random().toFixed(9).slice(2)}$`,ao="?"+ie,Fn=`<${ao}>`,he=document,Ve=()=>he.createComment(""),He=a=>a===null||typeof a!="object"&&typeof a!="function",qt=Array.isArray,On=a=>qt(a)||typeof a?.[Symbol.iterator]=="function",Bt=`[ 	
\f\r]`,Ue=/<(?:(!--|\/[^a-zA-Z])|(\/?[a-zA-Z][^>\s]*)|(\/?$))/g,Ja=/-->/g,Xa=/>/g,de=RegExp(`>|${Bt}(?:([^\\s"'>=/]+)(${Bt}*=${Bt}*(?:[^ 	
\f\r"'\`<>=]|("|')|))|$)`,"g"),Za=/'/g,Qa=/"/g,oo=/^(?:script|style|textarea|title)$/i,Kt=a=>(e,...t)=>({_$litType$:a,strings:e,values:t}),r=Kt(1),Rs=Kt(2),Is=Kt(3),ue=Symbol.for("lit-noChange"),d=Symbol.for("lit-nothing"),eo=new WeakMap,pe=he.createTreeWalker(he,129);function no(a,e){if(!qt(a)||!a.hasOwnProperty("raw"))throw Error("invalid template strings array");return Ya!==void 0?Ya.createHTML(e):e}var Bn=(a,e)=>{let t=a.length-1,o=[],n,s=e===2?"<svg>":e===3?"<math>":"",i=Ue;for(let c=0;c<t;c++){let l=a[c],u,g,h=-1,f=0;for(;f<l.length&&(i.lastIndex=f,g=i.exec(l),g!==null);)f=i.lastIndex,i===Ue?g[1]==="!--"?i=Ja:g[1]!==void 0?i=Xa:g[2]!==void 0?(oo.test(g[2])&&(n=RegExp("</"+g[2],"g")),i=de):g[3]!==void 0&&(i=de):i===de?g[0]===">"?(i=n??Ue,h=-1):g[1]===void 0?h=-2:(h=i.lastIndex-g[2].length,u=g[1],i=g[3]===void 0?de:g[3]==='"'?Qa:Za):i===Qa||i===Za?i=de:i===Ja||i===Xa?i=Ue:(i=de,n=void 0);let p=i===de&&a[c+1].startsWith("/>")?" ":"";s+=i===Ue?l+Fn:h>=0?(o.push(u),l.slice(0,h)+to+l.slice(h)+ie+p):l+ie+(h===-2?c:p)}return[no(a,s+(a[t]||"<?>")+(e===2?"</svg>":e===3?"</math>":"")),o]},Ge=class a{constructor({strings:e,_$litType$:t},o){let n;this.parts=[];let s=0,i=0,c=e.length-1,l=this.parts,[u,g]=Bn(e,t);if(this.el=a.createElement(u,o),pe.currentNode=this.el.content,t===2||t===3){let h=this.el.content.firstChild;h.replaceWith(...h.childNodes)}for(;(n=pe.nextNode())!==null&&l.length<c;){if(n.nodeType===1){if(n.hasAttributes())for(let h of n.getAttributeNames())if(h.endsWith(to)){let f=g[i++],p=n.getAttribute(h).split(ie),_=/([.?@])?(.*)/.exec(f);l.push({type:1,index:s,name:_[2],strings:p,ctor:_[1]==="."?jt:_[1]==="?"?Vt:_[1]==="@"?Ht:$e}),n.removeAttribute(h)}else h.startsWith(ie)&&(l.push({type:6,index:s}),n.removeAttribute(h));if(oo.test(n.tagName)){let h=n.textContent.split(ie),f=h.length-1;if(f>0){n.textContent=ht?ht.emptyScript:"";for(let p=0;p<f;p++)n.append(h[p],Ve()),pe.nextNode(),l.push({type:2,index:++s});n.append(h[f],Ve())}}}else if(n.nodeType===8)if(n.data===ao)l.push({type:2,index:s});else{let h=-1;for(;(h=n.data.indexOf(ie,h+1))!==-1;)l.push({type:7,index:s}),h+=ie.length-1}s++}}static createElement(e,t){let o=he.createElement("template");return o.innerHTML=e,o}};function ve(a,e,t=a,o){if(e===ue)return e;let n=o!==void 0?t._$Co?.[o]:t._$Cl,s=He(e)?void 0:e._$litDirective$;return n?.constructor!==s&&(n?._$AO?.(!1),s===void 0?n=void 0:(n=new s(a),n._$AT(a,t,o)),o!==void 0?(t._$Co??(t._$Co=[]))[o]=n:t._$Cl=n),n!==void 0&&(e=ve(a,n._$AS(a,e.values),n,o)),e}var Ut=class{constructor(e,t){this._$AV=[],this._$AN=void 0,this._$AD=e,this._$AM=t}get parentNode(){return this._$AM.parentNode}get _$AU(){return this._$AM._$AU}u(e){let{el:{content:t},parts:o}=this._$AD,n=(e?.creationScope??he).importNode(t,!0);pe.currentNode=n;let s=pe.nextNode(),i=0,c=0,l=o[0];for(;l!==void 0;){if(i===l.index){let u;l.type===2?u=new qe(s,s.nextSibling,this,e):l.type===1?u=new l.ctor(s,l.name,l.strings,this,e):l.type===6&&(u=new Gt(s,this,e)),this._$AV.push(u),l=o[++c]}i!==l?.index&&(s=pe.nextNode(),i++)}return pe.currentNode=he,n}p(e){let t=0;for(let o of this._$AV)o!==void 0&&(o.strings!==void 0?(o._$AI(e,o,t),t+=o.strings.length-2):o._$AI(e[t])),t++}},qe=class a{get _$AU(){return this._$AM?._$AU??this._$Cv}constructor(e,t,o,n){this.type=2,this._$AH=d,this._$AN=void 0,this._$AA=e,this._$AB=t,this._$AM=o,this.options=n,this._$Cv=n?.isConnected??!0}get parentNode(){let e=this._$AA.parentNode,t=this._$AM;return t!==void 0&&e?.nodeType===11&&(e=t.parentNode),e}get startNode(){return this._$AA}get endNode(){return this._$AB}_$AI(e,t=this){e=ve(this,e,t),He(e)?e===d||e==null||e===""?(this._$AH!==d&&this._$AR(),this._$AH=d):e!==this._$AH&&e!==ue&&this._(e):e._$litType$!==void 0?this.$(e):e.nodeType!==void 0?this.T(e):On(e)?this.k(e):this._(e)}O(e){return this._$AA.parentNode.insertBefore(e,this._$AB)}T(e){this._$AH!==e&&(this._$AR(),this._$AH=this.O(e))}_(e){this._$AH!==d&&He(this._$AH)?this._$AA.nextSibling.data=e:this.T(he.createTextNode(e)),this._$AH=e}$(e){let{values:t,_$litType$:o}=e,n=typeof o=="number"?this._$AC(e):(o.el===void 0&&(o.el=Ge.createElement(no(o.h,o.h[0]),this.options)),o);if(this._$AH?._$AD===n)this._$AH.p(t);else{let s=new Ut(n,this),i=s.u(this.options);s.p(t),this.T(i),this._$AH=s}}_$AC(e){let t=eo.get(e.strings);return t===void 0&&eo.set(e.strings,t=new Ge(e)),t}k(e){qt(this._$AH)||(this._$AH=[],this._$AR());let t=this._$AH,o,n=0;for(let s of e)n===t.length?t.push(o=new a(this.O(Ve()),this.O(Ve()),this,this.options)):o=t[n],o._$AI(s),n++;n<t.length&&(this._$AR(o&&o._$AB.nextSibling,n),t.length=n)}_$AR(e=this._$AA.nextSibling,t){for(this._$AP?.(!1,!0,t);e!==this._$AB;){let o=Wa(e).nextSibling;Wa(e).remove(),e=o}}setConnected(e){this._$AM===void 0&&(this._$Cv=e,this._$AP?.(e))}},$e=class{get tagName(){return this.element.tagName}get _$AU(){return this._$AM._$AU}constructor(e,t,o,n,s){this.type=1,this._$AH=d,this._$AN=void 0,this.element=e,this.name=t,this._$AM=n,this.options=s,o.length>2||o[0]!==""||o[1]!==""?(this._$AH=Array(o.length-1).fill(new String),this.strings=o):this._$AH=d}_$AI(e,t=this,o,n){let s=this.strings,i=!1;if(s===void 0)e=ve(this,e,t,0),i=!He(e)||e!==this._$AH&&e!==ue,i&&(this._$AH=e);else{let c=e,l,u;for(e=s[0],l=0;l<s.length-1;l++)u=ve(this,c[o+l],t,l),u===ue&&(u=this._$AH[l]),i||(i=!He(u)||u!==this._$AH[l]),u===d?e=d:e!==d&&(e+=(u??"")+s[l+1]),this._$AH[l]=u}i&&!n&&this.j(e)}j(e){e===d?this.element.removeAttribute(this.name):this.element.setAttribute(this.name,e??"")}},jt=class extends $e{constructor(){super(...arguments),this.type=3}j(e){this.element[this.name]=e===d?void 0:e}},Vt=class extends $e{constructor(){super(...arguments),this.type=4}j(e){this.element.toggleAttribute(this.name,!!e&&e!==d)}},Ht=class extends $e{constructor(e,t,o,n,s){super(e,t,o,n,s),this.type=5}_$AI(e,t=this){if((e=ve(this,e,t,0)??d)===ue)return;let o=this._$AH,n=e===d&&o!==d||e.capture!==o.capture||e.once!==o.once||e.passive!==o.passive,s=e!==d&&(o===d||n);n&&this.element.removeEventListener(this.name,this,o),s&&this.element.addEventListener(this.name,this,e),this._$AH=e}handleEvent(e){typeof this._$AH=="function"?this._$AH.call(this.options?.host??this.element,e):this._$AH.handleEvent(e)}},Gt=class{constructor(e,t,o){this.element=e,this.type=6,this._$AN=void 0,this._$AM=t,this.options=o}get _$AU(){return this._$AM._$AU}_$AI(e){ve(this,e)}};var Un=je.litHtmlPolyfillSupport;Un?.(Ge,qe),(je.litHtmlVersions??(je.litHtmlVersions=[])).push("3.3.3");var so=(a,e,t)=>{let o=t?.renderBefore??e,n=o._$litPart$;if(n===void 0){let s=t?.renderBefore??null;o._$litPart$=n=new qe(e.insertBefore(Ve(),s),s,void 0,t??{})}return n._$AI(a),n};var Ke=globalThis,X=class extends ae{constructor(){super(...arguments),this.renderOptions={host:this},this._$Do=void 0}createRenderRoot(){var t;let e=super.createRenderRoot();return(t=this.renderOptions).renderBefore??(t.renderBefore=e.firstChild),e}update(e){let t=this.render();this.hasUpdated||(this.renderOptions.isConnected=this.isConnected),super.update(e),this._$Do=so(t,this.renderRoot,this.renderOptions)}connectedCallback(){super.connectedCallback(),this._$Do?.setConnected(!0)}disconnectedCallback(){super.disconnectedCallback(),this._$Do?.setConnected(!1)}render(){return ue}};X._$litElement$=!0,X.finalized=!0,Ke.litElementHydrateSupport?.({LitElement:X});var jn=Ke.litElementPolyfillSupport;jn?.({LitElement:X});(Ke.litElementVersions??(Ke.litElementVersions=[])).push("4.2.2");var io={name:"ha-ffbb-tracker-card",version:"1.5.0",private:!0,type:"module",description:"Tooling for ha-ffbb-tracker-card.js: unit tests for the pure helper functions, a linter for all card JS, and the esbuild bundle that produces dist/ha-ffbb-tracker-card.js.",license:"GPL-3.0-only",repository:{type:"git",url:"git+https://github.com/Adrien40/ha-ffbb-tracker-card.git"},homepage:"https://github.com/Adrien40/ha-ffbb-tracker-card#readme",bugs:{url:"https://github.com/Adrien40/ha-ffbb-tracker-card/issues"},scripts:{build:"node build.mjs",watch:"node build.mjs --watch",test:"vitest run","test:coverage":"vitest run --coverage","test:dist":"vitest run --config vitest.dist.config.js",lint:"eslint src/ scripts/",typecheck:"tsc -p tsconfig.json",check:"npm run lint && npm run typecheck && npm run test:coverage && npm run build && npm run test:dist",screenshots:"node scripts/generate-screenshots.mjs","preview-gif":"node scripts/generate-preview-gif.mjs"},devDependencies:{"@eslint/js":"^10.0.1","@vitest/coverage-v8":"^5.1.2",esbuild:"^0.28.0",eslint:"^10.10.0",gifenc:"^1.0.3",globals:"^17.12.0","happy-dom":"^21.0.4",pngjs:"^7.0.0",typescript:"^7.0.2",vitest:"^5.0.1"},dependencies:{lit:"^3.3.3"}};var We=io.version;var ge={custom_team_name:"",logo_size:"medium",logo_click_action:"team_url",default_match_view:"auto",accent_color:"default",custom_accent_color:"",show_title:!0,title:"",icon:"mdi:basketball",show_header:!0,show_rank:!0,rank_badge_style:"outline",show_match_card:!0,match_card_layout:"full",compact_info_bar:!1,show_stats_card:!1,show_standings_card:!1,stats_title:"",stats_icon:"mdi:chart-donut",show_stats_details:!0,colored_stats:!1,standings_title:"",standings_icon:"mdi:format-list-numbered",standings_popup_detailed:!1,show_form:!0,colored_form:!1,show_venue:!0,show_watermark:!0,show_calendar_logos:!0,show_standings_logos:!0,disable_external_links:!1};var ro={nextOpponent:["prochain_match_adversaire","next_match_opponent"],nextDate:["prochain_match_date","next_match_date"],nextLocation:["prochain_match_lieu","next_match_location"],nextVenue:["prochain_match_terrain","next_match_venue","next_match_venue_type"],lastScore:["dernier_match_score","last_match_score"],lastOpponent:["dernier_match_adversaire","last_match_opponent"],lastResult:["dernier_match_resultat","last_match_result"],lastDate:["dernier_match_date","last_match_date"],poule:["poule","pool"],rank:["classement","rank"],rankEvolution:["classement_evolution","rank_evolution"],form:["forme_recente","recent_form","form"]},lo={matchInProgress:["match_en_cours","match_in_progress"]},Wt=["prochain_match","next_match","dernier_match","last_match","classement","rank","poule","pool","forme_recente","recent_form","form","game_day","jour_de_match","match_en_cours","match_in_progress","changement_de_phase_probable","phase_change_suspected"],Zs=new RegExp(`^(sensor|binary_sensor)\\.([a-z0-9_]+?)_(${Wt.join("|")})`),ut="ffbb_tracker",Hn={nextOpponent:"next_match_opponent",nextDate:"next_match_date",nextLocation:"next_match_location",nextVenue:"next_match_venue_type",lastScore:"last_match_score",lastOpponent:"last_match_opponent",lastResult:"last_match_result",lastDate:"last_match_date",poule:"poule",rank:"rank",rankEvolution:"rank_evolution",form:"form",matchInProgress:"match_in_progress"},co=new Map(Object.entries(Hn).map(([a,e])=>[e,a]));var Gn=["win","loss","draw"],qn="/ffbb_tracker/brand/icon.png";function Kn(a){return a&&/^https?:\/\//i.test(a)?new URL("./brand/icon.png",a).pathname:qn}var A=Kn(import.meta.url);function gt(a){return typeof a=="string"?a:typeof a=="number"?String(a):""}function M(a){return typeof a=="number"&&Number.isFinite(a)?String(a):typeof a=="string"?a.trim():""}function Ae(a,e){let t=M(e);return!t||!Array.isArray(a)?null:a.find(o=>o&&M(o.engagement_id)===t)||null}var po={fr:{win:"V",loss:"D",draw:"N"},en:{win:"W",loss:"L",draw:"D"}};function Jt(a){let e=String(a??"").trim().toLowerCase();return e?e.replace(/_/g,"-").split("-")[0]:""}function Xt(a,e){let t=String(a??"").trim().toUpperCase();if(!t)return null;let o=Jt(e);if(o){let n=po[o]||po.en,s=Object.keys(n).find(i=>n[i]===t);if(s)return s}return t==="V"||t==="W"?"win":t==="L"?"loss":t==="N"?"draw":t==="D"?o?null:"loss":null}function Zt(a,e){return Xt(a,e)??"draw"}function Ye(a,e,t){let o=Jt(e);return!o||typeof a!="string"||!t?a:a.split("-").map(n=>{let s=Xt(n,o);return s&&t[s]||n}).join("-")}function ft(a,e,t){let o=Jt(e);if(!o||typeof a!="string"||!t)return a;let n=/^(\d+)\s*([A-Za-z])$/.exec(a.trim());if(!n)return a;let s=Xt(n[2],o);return s?`${n[1]}${t[s]||n[2]}`:a}function Je(a,e=""){if(typeof a?.is_home=="boolean")return{isHomeMyTeam:a.is_home,isAwayMyTeam:!a.is_home};let t=M(e),o=M(a?.home_engagement_id),n=M(a?.away_engagement_id);return{isHomeMyTeam:!!t&&o===t,isAwayMyTeam:!!t&&n===t}}function Le(a,e,t=null){if(!a||!e)return null;let o=Jn(a,e),n=Wn(a,e,t);if(!n||!o)return o;let s={};for(let i of Object.keys(o))s[i]=n[i]??o[i];return s}function fo(a){let e=a?.entities;if(!e||typeof e!="object")return"";let t=a?.states??{};return Object.keys(e).filter(o=>o.startsWith("sensor.")&&e[o]?.platform===ut&&!!t[o]).sort()[0]??""}function Wn(a,e,t){let o=t?.[a];if(!t||!o?.device_id||o.platform&&o.platform!==ut)return null;let n={},s=!1;for(let[i,c]of Object.entries(t)){if(c?.device_id!==o.device_id||c.platform&&c.platform!==ut)continue;let l=co.get(c.translation_key);l&&e[i]&&(n[l]=e[i],s=!0)}return s?n:null}function Yn(a,e,t){let o=s=>{for(let i of s)if(t[i])return t[i];return null},n={};for(let[s,i]of Object.entries(ro))n[s]=o(i.map(c=>`${a}${c}`));for(let[s,i]of Object.entries(lo))n[s]=o(i.map(c=>`${e}${c}`));return n}function Jn(a,e){let t=a.slice(a.indexOf(".")+1),o=[];for(let i=1;i<t.length;i++)if(t[i]==="_"&&Wt.some(c=>t.startsWith(c,i+1))){let c=t.slice(0,i);o.push([`sensor.${c}_`,`binary_sensor.${c}_`])}if(o.length===0){let i=t.lastIndexOf("_"),c=i>0?t.slice(0,i):t;o.push([`sensor.${c}_`,`binary_sensor.${c}_`])}let n=null,s=-1;for(let[i,c]of o){let l=Yn(i,c,e),u=Object.values(l).filter(Boolean).length;u>s&&(n=l,s=u)}return n}function F(a){return/^exempt(?:[\s-]+\d+)?$/.test(String(a??"").trim().toLowerCase())}function Xn(a,e){let t=Ae(e,a);return t?t.position??t.rank??null:null}function ke(a,e){if(a==null||a===""||typeof a=="boolean"||isNaN(Number(a)))return null;let t=parseInt(a,10);if(!Number.isFinite(t)||t<=0)return null;if(e==="fr")return t===1?"1er":`${t}e`;let o=t%10,n=t%100;return o===1&&n!==11?`${t}st`:o===2&&n!==12?`${t}nd`:o===3&&n!==13?`${t}rd`:`${t}th`}function Xe(a,e){if(typeof a!="string")return null;let t=a.match(/^\s*(\d+)\s*-\s*(\d+)\s*$/);if(!t)return null;let[,o,n]=t;return e?{my:o,opponent:n,mineFirst:!0}:{my:n,opponent:o,mineFirst:!1}}function Zn(a,e,t){let o=i=>/^\d+$/.test(String(i??"").trim())?Number(i):null,n=o(e?.team_score),s=o(e?.opponent_score);if(n===null||s===null){let i=typeof a=="string"?a.match(/^\s*(\d+)\s*-\s*(\d+)\s*$/):null;if(!i)return a;n=Number(i[1]),s=Number(i[2])}return t?`${n} - ${s}`:`${s} - ${n}`}function mt(a,e,t){let o=Ae(e,a);if(!o)return null;for(let n of t)if(o[n]){let s=U(o[n]);if(s)return s}return null}function Qn(a){if(!Array.isArray(a)||a.length<2)return a;let e=a.map(t=>{let o=parseInt(String(t?.round??"").trim(),10);return Number.isFinite(o)?o:null});return e.some(t=>t===null)||new Set(e).size!==e.length?a:a.map((t,o)=>({m:t,r:e[o]})).sort((t,o)=>t.r-o.r).map(t=>t.m)}function Qt(a,e){return Qn(es(a,e))}function es(a,e){let t=a?.poule?.attributes?.calendar||a?.poule?.attributes?.matches||a?.poule?.attributes?.schedule;if(Array.isArray(t)&&t.length>0)return t;let o=a?.nextDate?.attributes?.calendar||a?.nextDate?.attributes?.matches;if(Array.isArray(o)&&o.length>0)return o;let n=a?.rank?.attributes?.calendar||a?.rank?.attributes?.matches;if(Array.isArray(n)&&n.length>0)return n;let s=e?.attributes?.calendar||e?.attributes?.matches;return Array.isArray(s)&&s.length>0?s:[]}function U(a){if(!a||typeof a!="string")return null;let e=a.trim();return e.startsWith("http://")||e.startsWith("https://")||e.startsWith("/local/")||e.startsWith("/api/")||e.startsWith("/ffbb_tracker/")?e:e.startsWith("/")?`https://competitions.ffbb.com${e}`:null}function ea(a){let e=o=>{if(typeof o!="string"||!o.trim())return!1;try{return new Intl.DateTimeFormat("en-US",{timeZone:o.trim()}),!0}catch{return!1}},t=a?.locale?.time_zone;if(t==="server"){let o=a?.config?.time_zone;return e(o)?o.trim():void 0}if(t!=="local"&&e(t))return t.trim()}function Se(a,e){let t=new Intl.DateTimeFormat("en-US",{timeZone:e,year:"numeric",month:"numeric",day:"numeric"}).formatToParts(a),o=n=>Number(t.find(s=>s.type===n)?.value);return Math.round(Date.UTC(o("year"),o("month")-1,o("day"))/864e5)}function ta(a){if(!a||a==="unknown"||a==="unavailable")return null;let e=new Date(a);return isNaN(e.getTime())?null:e}function ho(a,e=new Date,t=void 0){let o=ta(a);return o?Se(o,t)===Se(e,t):!1}function mo(a,e=new Date,t=void 0){let o=ta(a);return o?e.getTime()>=o.getTime()&&Se(e,t)<=Se(o,t)+1:!1}function ts(a,e=new Date,t=void 0){let o=ta(a);return o?Se(e,t)>=Se(o,t)-1:!1}var aa=3;function oa(a){let e=Number(a?.nextDate?.attributes?.result_grace_hours);return Number.isFinite(e)&&e>0?e:aa}var _o=a=>a?a.score?String(a.score):a.home_score!=null&&a.away_score!=null?`${a.home_score} - ${a.away_score}`:"":"",Ce=a=>!!(a&&(a.is_played||_o(a))),oe=a=>Date.parse(a?.date??a?.datetime);function _t(a,e=new Date,t=aa){if(!a||a.is_exempt||Ce(a))return!1;let o=oe(a);return Number.isNaN(o)?!1:e.getTime()-o>t*36e5}function uo(a,e=new Date,t=void 0){if(!Array.isArray(a))return-1;let o=-1,n=-1/0;for(let s=0;s<a.length;s++){let i=a[s],c=i?.date??i?.datetime;if(i&&!Ce(i)&&c&&mo(c,e,t)){let l=oe(i),u=Number.isFinite(l)?l:-1/0;(o===-1||u>=n)&&(o=s,n=u)}}return o}function as(a){let e=-1,t=-1/0;for(let o=0;o<a.length;o++){let n=oe(a[o]);Number.isFinite(n)&&(e===-1||n>=t)&&(e=o,t=n)}return e!==-1?e:a.length-1}function os(a){if(!Array.isArray(a))return-1;let e=-1,t=-1/0;for(let o=0;o<a.length;o++){if(!Ce(a[o]))continue;let n=oe(a[o]),s=Number.isFinite(n)?n:-1/0;(e===-1||s>=t)&&(e=o,t=s)}return e}function na(a,e=new Date,t=aa){if(!Array.isArray(a))return-1;let o=i=>!!i?.is_exempt,n=i=>{let c=-1,l=1/0;return a.forEach((u,g)=>{if(!i(u))return;let h=oe(u),f=Number.isFinite(h)?h:1/0;(c===-1||f<l)&&(c=g,l=f)}),c},s=n(i=>!o(i)&&!Ce(i)&&!_t(i,e,t));return s!==-1?s:n(i=>!o(i)&&!Ce(i))}function go(a,e,t){if(!Array.isArray(a)||!Number.isInteger(e)||e<0||e>=a.length)return-1;let o=a.map((c,l)=>l),n=o.filter(c=>Number.isFinite(oe(a[c]))),s=[...n].sort((c,l)=>oe(a[c])-oe(a[l])||c-l);n.forEach((c,l)=>{o[c]=s[l]});let i=o.indexOf(e)+(t==="prev"?-1:1);return i>=0&&i<o.length?o[i]:-1}function ns(a,{matchNumber:e,dateStr:t}={}){if(!Array.isArray(a))return-1;let o=String(e??"").trim();if(o){let s=a.findIndex(i=>String(i?.match_number??"").trim()===o);if(s!==-1)return s}let n=Date.parse(t);return Number.isNaN(n)?-1:a.findIndex(s=>oe(s)===n)}function ss({defaultView:a="auto",manualView:e=null,isLive:t=!1,lastDate:o=null,hasLastScore:n=!1,hasLastMatch:s=!0,nextDate:i=null,hasNextMatch:c=!1,nextIsStale:l=!1,now:u=new Date,timeZone:g=void 0}={}){return t||!s?!1:e!==null?e==="last":a==="next"?!1:a==="last"?!(!n||c&&!l&&ts(i,u,g)):!!(n&&(l||mo(o,u,g)))}var is=["match","standings","both"];function J(a){return a&&a!=="unknown"&&a!=="unavailable"?a:""}function sa(a){return is.includes(a?.display_mode)?a.display_mode:"match"}function bt(a){if(!a||typeof a!="object")return{};if(a.show_match_card!==void 0||a.show_stats_card!==void 0||a.show_standings_card!==void 0||!a.display_mode)return a;let t=sa(a);return{...a,show_match_card:t!=="standings",show_stats_card:!1,show_standings_card:t!=="match"}}function re(a){if(a?.show_match_card!==void 0||a?.show_stats_card!==void 0||a?.show_standings_card!==void 0)return{match:a?.show_match_card!==!1,stats:!!a?.show_stats_card,standings:!!a?.show_standings_card};let t=sa(a);return{match:t!=="standings",stats:!1,standings:t!=="match"}}var rs=3,ls=1,cs=2,ds=3,ps=["compact_symmetric","compact_aligned"];function bo(a){let e=a?.match_card_layout;return ps.includes(e)?e:"full"}function Ze(a){return bo(a)!=="full"}var hs=3,us=2;function gs(a){let e=Number.isFinite(a)&&a>0?a:0;return hs+Math.ceil(e/us)}function xo({config:a,standings:e}={}){let t=re(a),o=Array.isArray(e)?e.length:0,n=0;return t.match&&(n+=Ze(a)?a?.compact_info_bar?cs:ls:rs),t.stats&&(n+=ds),t.standings&&(n+=gs(o)),n||1}function xt(a){return Array.isArray(a)?[...a].sort((e,t)=>{let o=n=>{let s=parseInt(n?.position??n?.rank,10);return isNaN(s)?999:s};return o(e)-o(t)}):[]}function fs(a,e){return typeof CSS<"u"&&typeof CSS.supports=="function"?CSS.supports(a,e):null}var ms=/^(#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})|(rgb|rgba|hsl|hsla)\(\s*[\d.]+%?(deg)?\s*[,\s]\s*[\d.]+%?\s*[,\s]\s*[\d.]+%?(\s*[,/]\s*[\d.]+%?)?\s*\))$/i;function Qe(a,e=fs){if(typeof a!="string")return!1;let t=a.trim();if(!t||/[;{}<>\\"']/.test(t))return!1;let o=e("color",t);return typeof o=="boolean"?o:ms.test(t)}function ia(a){let e=a?.accent_color||"default";return e==="theme"?"var(--primary-color)":e==="custom"&&Qe(a?.custom_accent_color)?a.custom_accent_color.trim():"#ff6b00"}function yo(a,e){if(a==="12"||a==="am_pm")return!0;if(a==="24"||a==="twenty_four")return!1;let t=a==="system"?void 0:e;try{let o=new Intl.DateTimeFormat(t,{hour:"numeric"}).resolvedOptions();return typeof o.hour12=="boolean"?o.hour12:o.hourCycle==="h12"||o.hourCycle==="h11"}catch{return!1}}function ra(a,e="en-US",{hour12:t,timeZone:o}={}){if(!a||a==="unknown"||a==="unavailable")return null;let n=new Date(a);if(isNaN(n.getTime()))return null;let s=typeof t=="boolean"?{hour:t?"numeric":"2-digit",minute:"2-digit",hourCycle:t?"h12":"h23"}:{hour:"2-digit",minute:"2-digit"},i=(c,l)=>({weekday:n.toLocaleDateString(c,{weekday:"short",timeZone:l}),day:n.toLocaleDateString(c,{day:"numeric",month:"short",timeZone:l}),time:n.toLocaleTimeString(c,{...s,timeZone:l})});try{return i(e||"en-US",o)}catch{try{return i(e||"en-US",void 0)}catch{return i("en-US",void 0)}}}function Yt({isHome:a=!0,isMyTeam:e=a,teamId:t="",entities:o={},opponentSensor:n=null,selectedEntity:s=null}={}){let i=(c,l)=>{if(!c||typeof c!="object")return null;for(let u of l)if(c[u]){let g=U(c[u]);if(g)return g}return null};if(e){let c=i(n?.attributes,["team_url","team_link"]);if(c)return c;let l=[s,o?.nextDate,o?.lastDate,o?.rank];for(let h of l){let f=i(h?.attributes,["team_url","team_link"]);if(f)return f}let u=o?.rank?.attributes?.standings||s?.attributes?.standings,g=mt(t,u,["team_url","url","link"]);if(g)return g}else{let c=i(n?.attributes,["opponent_url","opponent_team_url","opponent_link"]);if(c)return c;let l=o?.rank?.attributes?.standings||s?.attributes?.standings,u=mt(t,l,["team_url","url","link"]);if(u)return u}return null}function yt({teamId:a="",matchLogo:e=null,isMyTeam:t=!1,myTeamLogo:o=null,nextOpponentId:n="",nextOpponentLogo:s=null,lastOpponentId:i="",lastOpponentLogo:c=null,standings:l=null}={}){let u=U(e);if(u)return u;let g=U(o);if(t&&g&&g!==A)return g;let h=M(a);if(h){if(M(n)===h){let p=U(s);if(p)return p}if(M(i)===h){let p=U(c);if(p)return p}let f=mt(h,l,["team_logo_url","opponent_logo_url","logo_url","logo","team_logo","club_logo","crest","image","image_url","badge"]);if(f)return f}return t&&g?g:A}function wo({entities:a={},config:e={},manualView:t=null,matchIndex:o=null,states:n={},lang:s="fr",locale:i=null,hour12:c=void 0,t:l=(p,_="")=>_,isPreview:u=!1,now:g=new Date,instanceLanguage:h="",timeZone:f=void 0}={}){let p=L=>!!(L&&L!=="unknown"&&L!=="unavailable"),_=!!(a.matchInProgress&&a.matchInProgress.state==="on"),m=_&&t===null&&typeof o!="number",x=a.lastScore?.state,y=p(x),D=a.nextDate?.state,N=p(D),S=y||p(a.lastOpponent?.state)||p(a.lastDate?.state),C=N||p(a.nextOpponent?.state),E=e.entity&&n?n[e.entity]:null,$=Qt(a,E),b=Array.isArray($)&&$.length>0,T=b?os($):-1,R=oa(a),G=b?na($,g,R):-1,H=b&&G===-1&&uo($,g,f)===-1&&!N&&y&&!m&&t===null&&e.default_match_view!=="next"||ss({defaultView:e.default_match_view||"auto",manualView:t,isLive:m,lastDate:a.lastDate?.state,hasLastScore:y,hasLastMatch:S,nextDate:D,hasNextMatch:N,nextIsStale:!!a.nextDate?.attributes?.is_stale&&Date.parse(D)<Date.parse(a.lastDate?.state),now:g,timeZone:f}),q=b&&!m&&!H&&t===null&&e.default_match_view!=="next"&&typeof o!="number"?uo($,g,f):-1,j=typeof o=="number"?o:q!==-1?q:null,O=L=>b?ns($,{matchNumber:a[L]?.attributes?.match_number,dateStr:a[L]?.state}):-1,I=(L,Ie)=>L!==-1?L:Ie,k=O("lastDate"),P=O("nextDate"),K=I(k,T),V=I(P,G),ee=b?as($):0,z;typeof j=="number"&&b?z=Math.max(0,Math.min(j,$.length-1)):t==="last"?z=K!==-1?K:0:t==="next"?z=V!==-1?V:ee:H?z=K!==-1?K:0:z=V!==-1?V:ee;let fe=b?V!==-1?V:ee!==-1?ee:K:-1,me=_&&(b&&fe!==-1?z===fe:t===null||t==="next"),w=typeof j=="number"&&b&&!!$[z]?$[z]:null,B=!me&&(w?Ce(w):H),Fo=b&&$.length>1||S&&C,tt=b&&$.length>1,fa=tt?go($,z,"prev"):-1,ma=tt?go($,z,"next"):-1,Oo=tt?fa!==-1:!B,Bo=tt?ma!==-1:B,_a=w?w.date??w.datetime:null,Uo=!B&&!me&&(w?!!(_a&&ho(_a,g,f)):N&&ho(D,g,f)),ba=a.poule?.attributes?.team||"",xa=gt(e.custom_team_name).trim(),kt=xa||ba||l("card.unknown_team","My team"),_e=M(a.poule?.attributes?.engagement_id),v,le,ce,Me,De,at,ot,nt,st,it,Ne,St,be,W,Y=B?a.lastOpponent:a.nextOpponent,rt=Y?.state;if(w){let L=w.home_team||"",Ie=w.away_team||"",{isHomeMyTeam:An}=Je(w,_e);v=An,le=v?Ie:L;let Rt=M(w.home_engagement_id),It=M(w.away_engagement_id);ce=v?It:Rt;let ne=ze=>a[ze]?.attributes,Da=M(ne("nextOpponent")?.opponent_engagement_id),Na=M(ne("lastOpponent")?.opponent_engagement_id),Ln=ne("nextOpponent")?.team_logo_url||ne("lastOpponent")?.team_logo_url||ne("nextDate")?.team_logo_url||ne("lastDate")?.team_logo_url||null,Ra=a.rank?.attributes?.standings,Ia=B?z===K:z===V,za=Ia?U(Y?.attributes?.opponent_logo_url):null,Pa=(ze,Pe,zt,we)=>{let Fe=yt({teamId:we?_e:Pe,matchLogo:zt,isMyTeam:we,myTeamLogo:Ln,nextOpponentId:Da,nextOpponentLogo:ne("nextOpponent")?.opponent_logo_url,lastOpponentId:Na,lastOpponentLogo:ne("lastOpponent")?.opponent_logo_url,standings:Ra});return Fe===A&&!we&&!F(ze)&&za?za:Fe},Fa=Pa(L,Rt,w.home_logo||w.home_team_logo,v),Oa=Pa(Ie,It,w.away_logo||w.away_team_logo,!v);Me=v?Fa:Oa,De=v?Oa:Fa;let Ba=(ze,Pe,zt,we)=>{if(!we&&F(ze))return null;let Fe=U(zt);if(Fe)return Fe;if(we)return Yt({isHome:!0,teamId:_e,entities:a,opponentSensor:Y,selectedEntity:E});if(Ia){let ct=U(Y?.attributes?.opponent_url);if(ct)return ct}for(let[ct,En]of[[a.nextOpponent,Da],[a.lastOpponent,Na]])if(Pe&&En===Pe){let Ua=U(ct?.attributes?.opponent_url);if(Ua)return Ua}return mt(Pe,Ra,["team_url","url","link"])};at=Ba(L,Rt,w.home_url,v),ot=Ba(Ie,It,w.away_url,!v),nt=w.gym_name||"",st=w.gym_city||"",it=w.formatted_address||"",Ne=w.date??w.datetime??null,St=String(w.round??""),be=!!w.is_stale,W=!!w.is_exempt||F(le)}else le=p(rt)?rt:l("card.unknown_opponent","Opponent"),ce=M(Y?.attributes?.opponent_engagement_id),v=B?a.lastScore?.attributes?.is_home??a.lastDate?.attributes?.is_home??!0:a.nextVenue?.state==="home"||a.nextOpponent?.attributes?.is_home===!0,Me=U(Y?.attributes?.team_logo_url)||A,De=U(Y?.attributes?.opponent_logo_url)||A,at=Yt({isHome:v,teamId:v?_e:ce,entities:a,opponentSensor:Y,selectedEntity:E}),ot=Yt({isHome:!v,teamId:v?ce:_e,entities:a,opponentSensor:Y,selectedEntity:E}),St=B?a.lastDate?.attributes?.round||"":a.nextDate?.attributes?.round||"",B?(nt=a.lastDate?.attributes?.gym_name||"",st=a.lastDate?.attributes?.gym_city||"",it=a.lastDate?.attributes?.formatted_address||""):(nt=a.nextLocation?.attributes?.gym_name||a.nextOpponent?.attributes?.gym_name||"",st=a.nextLocation?.attributes?.gym_city||a.nextOpponent?.attributes?.gym_city||"",it=a.nextLocation?.attributes?.formatted_address||a.nextOpponent?.attributes?.formatted_address||""),Ne=B?a.lastDate?.state:a.nextDate?.state,be=!!a.nextDate?.attributes?.is_stale,W=!B&&(!!a.nextDate?.attributes?.is_exempt||F(rt));W&&(le=l("card.exempt","Bye"),ce="",v?ot=null:at=null);let jo=v?kt:le,Vo=v?le:kt,Ho=v?Me:De,Go=v?De:Me,ya=W?null:Y?.entity_id,qo=v?e.entity:ya,Ko=v?ya:e.entity,Wo=J(a.poule?.attributes?.competition),Yo=J(a.poule?.state),Jo=ra(Ne,i||s,{hour12:c,timeZone:f}),Re={win:l("card.form_letter_win","W"),loss:l("card.form_letter_loss","L"),draw:l("card.form_letter_draw","D")},wa=ft(a.form?.attributes?.current_streak||"",h,Re),lt=a.form?.state,Ct=p(lt)?Ye(lt,h,Re):lt,xe=p(Ct),Xo=xe?Ct:u?Ye("V-V-D-V-N","fr",Re):"",Zo=xe?String(lt):u?"V-V-D-V-N":"",va=xe?h:"fr",Qo=Zo.split("-").filter(Boolean).map(L=>({result:Zt(L,va),label:Ye(L,va,Re)})),en=xe?wa:u?ft("2V","fr",Re):"",tn=e.show_form&&(xe||u),an=!!e.colored_form,on=!!e.show_venue&&b&&$.some(L=>L&&(L.gym_name||L.gym_city)),nn=e.show_title!==!1,At=gt(e.title).trim(),ye=l("card.default_title","Next match");me?ye=l("card.live_title","Live match"):B?ye=!!w&&T!==-1&&z!==T?l("card.played_title","Played match"):l("card.last_title","Last match"):W?ye=l("card.exempt_title","Bye week"):be&&(ye=l("card.postponed_title","Postponed match"));let sn=At?`${At} \u2022 ${ye}`:ye,rn=e.icon!==void 0?e.icon:"mdi:basketball",ln=`logo-box-${e.logo_size||"medium"}`,cn=sa(e),dn=re(e),$a=bo(e),pn=$a!=="full",hn=!!e.compact_info_bar,un=gt(e.stats_title).trim()||l("card.stats_title","Team stats"),gn=e.stats_icon!==void 0?e.stats_icon:"mdi:chart-donut",fn=e.show_stats_details!==!1,mn=!!e.colored_stats,_n=gt(e.standings_title).trim()||l("card.standings_title","Standings"),bn=e.standings_icon!==void 0?e.standings_icon:"mdi:format-list-numbered",ka=e.show_rank!==!1,Lt=a.rank?.state,Sa=p(Lt)?Lt:null,Ca=W?null:Xn(ce,a.rank?.attributes?.standings),Et=ke(Sa,s),Tt=ke(Ca,s),Mt=v?Et:Tt,Dt=v?Tt:Et;u&&ka&&(!Mt&&(v||!W)&&(Mt=ke(v?2:5,s)),!Dt&&(!v||!W)&&(Dt=ke(v?5:2,s)));let Aa=w||(!B&&P!==-1?$[P]:null),La=!!Aa&&!B&&!me&&!be&&!W&&_t(Aa,g,R),Nt=!!e.disable_external_links,xn=!Nt&&!me&&!B&&!La&&!be&&!W&&!!Ne,yn=!!(e.logo_click_action&&e.logo_click_action!=="none"&&!(Nt&&e.logo_click_action==="team_url")),wn=!Nt,vn=Array.isArray(a.rank?.attributes?.standings)&&a.rank.attributes.standings.length>0,$n=ia(e),Ea=!w||B&&z===K,kn=Ea&&p(a.lastScore?.state)?Zn(a.lastScore.state,a.lastScore.attributes,v):null,Ta=_o(w)||kn||"-",Ma=L=>Gn.includes(L)?L:null,Sn=Ma(w?.result)||(Ea?Ma(a.lastResult?.state):null),Cn=Xe(Ta,v);return{isValidState:p,isLive:me,lastScoreState:x,hasLastScore:y,nextDateState:D,hasNextMatch:N,hasLastMatchData:S,hasNextMatchData:C,canToggleView:Fo,canGoPrev:Oo,canGoNext:Bo,chevronPrevIndex:fa,chevronNextIndex:ma,currentIndex:z,hasCalendar:b,calendarMatches:$,displayedScore:Ta,displayedResult:Sn,scoreParts:Cn,isPostMatch:B,isGameDay:Uo,currentOpponentSensor:Y,officialTeamName:ba,configuredTeamName:xa,teamName:kt,rawOpponent:rt,opponentName:le,teamId:_e,opponentId:ce,isHome:v,teamLogoUrl:Me,opponentLogoUrl:De,leftName:jo,rightName:Vo,leftLogo:Ho,rightLogo:Go,leftUrl:at,rightUrl:ot,leftEntityId:qo,rightEntityId:Ko,competition:Wo,pouleName:Yo,roundNumber:St,gymName:nt,gymCity:st,gymAddress:it,targetDateStr:Ne,dateFormatted:Jo,formStreak:wa,formSequence:Ct,hasValidForm:xe,isPreview:u,displayFormSequence:Xo,displayFormTokens:Qo,displayFormStreak:en,showFormBlock:tn,coloredForm:an,reserveVenueRow:on,showTitle:nn,configuredTitle:At,titleText:sn,titleIcon:rn,displayMode:cn,visibleCards:dn,matchCardLayout:$a,isCompactMatch:pn,showCompactFooter:hn,statsTitle:un,statsIcon:gn,showStatsDetails:fn,coloredStats:mn,standingsTitle:_n,standingsIcon:bn,logoSizeClass:ln,showRank:ka,rawUserRank:Lt,userRankNum:Sa,opponentRankNum:Ca,userRankFormatted:Et,opponentRankFormatted:Tt,leftRank:Mt,rightRank:Dt,isCalendarClickable:xn,isLogoClickable:yn,isVenueClickable:wn,hasStandingsData:vn,accentColor:$n,isStale:be,isExempt:W,isResultPending:La}}var vo={card:{not_configured:"Carte non configur\xE9e",default_title:"Prochain match",unknown_team:"Mon \xE9quipe",unknown_opponent:"Adversaire",round:"Journ\xE9e",round_short:"J",live:"En direct",gameday:"Jour de match",postponed:"Report\xE9",postponed_title:"Match report\xE9",exempt:"Exempt",exempt_title:"Journ\xE9e d'exempt",result_pending:"R\xE9sultat en attente",result_pending_short:"En attente",win:"Victoire",loss:"D\xE9faite",draw:"Nul",your_score:"Notre score",home_short:"DOM",away_short:"EXT",opponent_score:"Score adversaire",form:"Forme",preview_example:"exemple",open_maps:"Ouvrir dans Google Maps",add_to_calendar:"Ajouter \xE0 Google Agenda",view_standings:"Voir le classement de la poule",view_form_details:"Voir le d\xE9tail de la forme",view_calendar:"Voir le calendrier complet de la saison",view_previous_match:"Afficher le match pr\xE9c\xE9dent",view_next_match:"Afficher le match suivant",close:"Fermer",view_team:"Voir {team}",standings_title:"Classement",calendar_title:"Calendrier de la saison",form_letter_win:"V",form_letter_loss:"D",form_letter_draw:"N",form_title:"D\xE9tail de la forme r\xE9cente",current_streak:"S\xE9rie en cours",table_team:"\xC9quipe",table_pts:"Pts",table_played:"J",table_wins:"G",table_losses:"P",table_draws:"N",table_group_matches:"Rencontres",table_irregularities:"I",table_penalties:"P\xE9n.",table_forfeits:"For.",table_defaults:"D\xE9f.",table_group_penalties:"P\xE9nalit\xE9s",table_referee:"Arb",table_coach:"Ent",table_group_points:"Points",table_scored:"M",table_conceded:"E",table_diff:"D",table_played_full:"Matchs jou\xE9s",table_wins_full:"Victoires",table_losses_full:"D\xE9faites",table_draws_full:"Matchs nuls",table_irregularities_full:"Irr\xE9gularit\xE9s",table_penalties_full:"P\xE9nalit\xE9s (total)",table_forfeits_full:"Forfaits",table_defaults_full:"D\xE9fauts",table_referee_full:"P\xE9nalit\xE9s arbitrage",table_coach_full:"P\xE9nalit\xE9s entra\xEEneur",table_scored_full:"Points marqu\xE9s",table_conceded_full:"Points encaiss\xE9s",table_diff_full:"Diff\xE9rence de points",no_standings:"Aucune donn\xE9e de classement disponible.",no_calendar:"Aucun calendrier de rencontres disponible.",no_form:"Aucune forme r\xE9cente disponible.",live_title:"Match en direct",played_title:"Match jou\xE9",last_title:"Dernier match",kickoff:"Coup d'envoi",calendar_details:"Match FFBB\xA0: {home} vs {away}",no_card_selected:"Aucune carte s\xE9lectionn\xE9e. Activez au moins une carte dans la configuration.",stats_title:"Datas de l'\xE9quipe",no_stats:"Aucune statistique disponible pour le moment.",stats_wins_label:"de victoires",stats_points_scored:"points marqu\xE9s",stats_points_conceded:"points encaiss\xE9s",stats_per_game:"/ Match",stats_points_diff:"Diff\xE9rence",stats_home_away:"Dom. / Ext."},editor:{entity:"\xC9quipe FFBB (capteur)",team_section:"\xC9quipe FFBB",entity_helper:"S\xE9lectionnez n'importe quel capteur de l'\xE9quipe",entity_missing:"\xAB {entity} \xBB n'existe plus (sans doute renomm\xE9e) : s\xE9lectionnez-la \xE0 nouveau.",entity_suggestion:"Suggestion : {entity}",custom_team_name:"Nom personnalis\xE9 de mon \xE9quipe",custom_team_name_helper:"Uniquement sur cette carte. Pour le changer partout, passez par la configuration de l'int\xE9gration FFBB Tracker.",logo_section:"Logos",logo_size:"Taille des logos",logo_size_small:"Petite",logo_size_medium:"Moyenne (par d\xE9faut)",logo_size_large:"Grande",logo_size_extra_large:"Tr\xE8s grande",logo_click_action:"Action au clic sur les logos du match",logo_click_action_helper:"Choisit ce qui s'ouvre lorsqu'on clique sur un logo d'\xE9quipe de la carte match.",logo_action_none:"Aucune action",logo_action_team_url:"Page officielle FFBB de l'\xE9quipe",logo_action_more_info:"Fiche d\xE9taill\xE9e (plus d'infos)",default_match_view:"Affichage initial",view_auto:"Dernier match jou\xE9 jusqu'\xE0 J+1",view_next:"Toujours le prochain match",view_last:"Dernier match (prochain match \xE0 J-1)",accent_color:"Couleur d'accentuation",accent_color_default:"Orange Basketball (par d\xE9faut)",accent_color_theme:"Th\xE8me Home Assistant",accent_color_custom:"Couleur personnalis\xE9e",custom_accent_color:"Code couleur personnalis\xE9 (HEX)",custom_accent_color_helper:"Exemple : #1e88e5 ou #ff6b00",custom_accent_color_invalid:"Couleur non valide (les noms de couleurs sont en Anglais : blue, red\u2026) : l'orange par d\xE9faut est utilis\xE9.",show_title:"Afficher le Titre",title:"Titre",title_helper:"Laissez vide pour un titre dynamique par d\xE9faut (\xAB Prochain match \xBB / \xAB Match en direct \xBB / \xAB Dernier match \xBB). Si renseign\xE9, il s'affiche en pr\xE9fixe devant ce titre dynamique.",icon:"Ic\xF4ne",show_header:"Afficher l'En-t\xEAte / Journ\xE9e",ranking_section:"Classement",show_rank:"Afficher le Classement des \xE9quipes",rank_badge_style:"Style des badges de classement",rank_badge_none:"Neutre (sans podium)",rank_badge_outline:"Bordure (or, argent, bronze) \u2014 (par d\xE9faut)",rank_badge_solid:"Plein m\xE9tallique (or, argent, bronze)",standings_popup_detailed:"Classement d\xE9taill\xE9 dans la popup",standings_popup_detailed_helper:"Affiche le tableau complet (m\xEAmes colonnes que la carte classement secondaire) \xE0 la place du tableau simple.",display_mode:"Cartes \xE0 afficher",show_match_card:"Carte Match",show_stats_card:"Carte Datas (Statistiques)",show_standings_card:"Carte Classement",match_card_section:"Carte Match",match_card_layout:"Format de la carte Match",match_layout_full:"Compl\xE8te (par d\xE9faut)",match_layout_compact_symmetric:"Compacte \u2014 Face \xE0 face",match_layout_compact_aligned:"Compacte \u2014 Empil\xE9e",compact_info_bar:"Afficher la barre d'infos (classement, forme, salle)",stats_card_section:"Carte Datas",stats_title:"Titre de la Carte Datas",stats_title_helper:"Laissez vide pour utiliser le titre par d\xE9faut",stats_icon:"Ic\xF4ne de la Carte Datas",show_stats_details:"Afficher les Moyennes, la Diff\xE9rence et le bilan Dom./Ext.",standings_card_section:"Carte Classement",standings_title:"Titre de la Carte Classement",standings_title_helper:"Laissez vide pour utiliser le titre par d\xE9faut",standings_icon:"Ic\xF4ne de la Carte Classement",show_form:"Afficher la Forme r\xE9cente",colored_form:"Colorer la Forme r\xE9cente",colored_stats:"Colorer les Jauges (Carte Datas)",show_venue:"Afficher la Salle",show_watermark:"Logos en transparence en arri\xE8re-plan",show_calendar_logos:"Logos d'\xE9quipe dans les lignes du calendrier",show_standings_logos:"Logos d'\xE9quipe dans les lignes de classement (popup et carte classement)",disable_external_links:"D\xE9sactiver les liens externes",disable_external_links_helper:"Emp\xEAche l'ouverture d'onglets externes (Google Maps, Google Agenda, Pages FFBB). Les fen\xEAtres internes restent actives.",tab_general:"G\xE9n\xE9ral",tab_appearance:"Apparence & Logos",tab_ranking_links:"Cartes & Liens",banner_empty:"S\xE9lectionnez un capteur d'\xE9quipe FFBB ci-dessous pour commencer.",banner_use_suggestion:"Utiliser {entity}",banner_custom_name_badge:"Nom personnalis\xE9",color_section:"Identit\xE9 & Couleurs",color_picker_label:"Choisir une couleur",color_presets_label:"Couleurs rapides",interactions_section:"Interactions & Liens",match_hidden_hint:"Carte match d\xE9sactiv\xE9e : les options propres \xE0 la carte de match sont masqu\xE9es."}};var $o={card:{not_configured:"Card not configured",default_title:"Next match",unknown_team:"My team",unknown_opponent:"Opponent",round:"Round",round_short:"R",live:"Live",gameday:"Game day",postponed:"Postponed",postponed_title:"Postponed match",exempt:"Bye",exempt_title:"Bye week",result_pending:"Result pending",result_pending_short:"Pending",win:"Win",loss:"Loss",draw:"Draw",your_score:"Our score",home_short:"HOME",away_short:"AWAY",opponent_score:"Opponent score",form:"Form",preview_example:"example",open_maps:"Open in Google Maps",add_to_calendar:"Add to Google Calendar",view_standings:"View league standings",view_form_details:"View form details",view_calendar:"View full season schedule",view_previous_match:"Show previous match",view_next_match:"Show next match",close:"Close",view_team:"View {team}",standings_title:"Standings",calendar_title:"Season schedule",form_letter_win:"W",form_letter_loss:"L",form_letter_draw:"D",form_title:"Recent form details",current_streak:"Current streak",table_team:"Team",table_pts:"Pts",table_played:"P",table_wins:"W",table_losses:"L",table_draws:"D",table_group_matches:"Games",table_irregularities:"I",table_penalties:"Pen.",table_forfeits:"Forf.",table_defaults:"Def.",table_group_penalties:"Penalties",table_referee:"Ref",table_coach:"Coach",table_group_points:"Points",table_scored:"F",table_conceded:"A",table_diff:"D",table_played_full:"Games played",table_wins_full:"Wins",table_losses_full:"Losses",table_draws_full:"Draws",table_irregularities_full:"Irregularities",table_penalties_full:"Penalties (total)",table_forfeits_full:"Forfeits",table_defaults_full:"Defaults",table_referee_full:"Referee penalties",table_coach_full:"Coach penalties",table_scored_full:"Points scored (for)",table_conceded_full:"Points conceded (against)",table_diff_full:"Points difference",no_standings:"No standings data available.",no_calendar:"No schedule available.",no_form:"No recent form data available.",live_title:"Live match",played_title:"Played match",last_title:"Last match",kickoff:"Kick-off",calendar_details:"FFBB match: {home} vs {away}",no_card_selected:"No card selected. Enable at least one card in the configuration.",stats_title:"Team stats",no_stats:"No statistics available yet.",stats_wins_label:"wins",stats_points_scored:"points scored",stats_points_conceded:"points conceded",stats_per_game:"/ Game",stats_points_diff:"Points diff",stats_home_away:"Home / Away"},editor:{entity:"FFBB team (sensor)",team_section:"FFBB Team",entity_helper:"Select any sensor belonging to the team",entity_missing:'"{entity}" no longer exists (probably renamed): select it again.',entity_suggestion:"Suggestion: {entity}",custom_team_name:"Custom name for my team",custom_team_name_helper:"This card only. To change it everywhere, use the FFBB Tracker integration settings.",logo_section:"Logos",logo_size:"Team logo size",logo_size_small:"Small",logo_size_medium:"Medium (default)",logo_size_large:"Large",logo_size_extra_large:"Extra Large",logo_click_action:"Action on match logos click",logo_click_action_helper:"Choose what opens when clicking a team logo on the match card.",logo_action_none:"No action",logo_action_team_url:"Official FFBB team page",logo_action_more_info:"Detailed view (more-info)",default_match_view:"Initial view",view_auto:"Last match played until D+1",view_next:"Always upcoming match",view_last:"Last match (upcoming match at D-1)",accent_color:"Accent color",accent_color_default:"Basketball orange (default)",accent_color_theme:"Home Assistant theme",accent_color_custom:"Custom color",custom_accent_color:"Custom color code (HEX)",custom_accent_color_helper:"Example: #1e88e5 or #ff6b00",custom_accent_color_invalid:"Not a valid color: the default orange is used.",show_title:"Show title",title:"Title",title_helper:'Leave blank for a dynamic default title ("Next match" / "Live match" / "Last match"). If filled in, it is shown as a prefix in front of that dynamic title.',icon:"Icon",show_header:"Show header / Round",ranking_section:"Ranking",show_rank:"Show team ranking",rank_badge_style:"Rank badge style",rank_badge_none:"Neutral (no podium)",rank_badge_outline:"Outline (gold, silver, bronze) \u2014 (default)",rank_badge_solid:"Solid metallic (gold, silver, bronze)",standings_popup_detailed:"Detailed standings in popup",standings_popup_detailed_helper:"Show the full table (same columns as the secondary standings card) instead of the simple one.",display_mode:"Cards to display",show_match_card:"Match card",show_stats_card:"Datas card (team stats)",show_standings_card:"Standings card",match_card_section:"Match card",match_card_layout:"Match card layout",match_layout_full:"Full (default)",match_layout_compact_symmetric:"Compact \u2014 Face to face",match_layout_compact_aligned:"Compact \u2014 Stacked",compact_info_bar:"Show info bar (rank, form, venue)",stats_card_section:"Datas card",stats_title:"Datas card title",stats_title_helper:"Leave blank for the default title",stats_icon:"Datas card icon",show_stats_details:"Show averages, point diff and home/away record",standings_card_section:"Standings card",standings_title:"Standings card title",standings_title_helper:"Leave blank for the default title",standings_icon:"Standings card icon",show_form:"Show recent form",colored_form:"Colorize recent form",colored_stats:"Colorize gauges (Datas card)",show_venue:"Show venue",show_watermark:"Transparent background logos",show_calendar_logos:"Team logos in the calendar rows",show_standings_logos:"Team logos in standings rows (popup and standings card)",disable_external_links:"Disable external links",disable_external_links_helper:"Prevents opening external tabs (Google Maps, Google Calendar, FFBB pages). Internal popups stay active.",tab_general:"General",tab_appearance:"Appearance & Logos",tab_ranking_links:"Cards & Links",banner_empty:"Select an FFBB team sensor below to get started.",banner_use_suggestion:"Use {entity}",banner_custom_name_badge:"Custom name",color_section:"Identity & Colors",color_picker_label:"Pick a color",color_presets_label:"Quick colors",interactions_section:"Interactions & Links",match_hidden_hint:"Match card is disabled: match-card-only options are hidden."}};var ko={fr:vo,en:$o};function wt(a){return(a?.locale?.language||a?.language||"en").substring(0,2).toLowerCase()}function Ee(a){return ko[a]||ko.en}function vt(a,e,t=""){if(!a||!e)return t;let o=e.split("."),n=a;for(let s of o){if(!n||typeof n!="object"||!(s in n))return t;n=n[s]}return typeof n=="string"?n:t}var So=te`
  :host {
    display: block;
  }
  ha-card {
    overflow: hidden;
    position: relative;
    container-type: inline-size;
  }
  @supports (width: 1cqw) {
    ha-card {
      --ffbb-logo-cap: max(44px, calc((100cqw - clamp(118px, 38cqw, 144px) - 76px) / 2));
    }
  }
  /* Visually hidden but readable by screen readers -- standard "sr-only"
     recipe (not display:none/visibility:hidden, which most ATs also skip). */
  .sr-only {
    position: absolute;
    width: 1px;
    height: 1px;
    padding: 0;
    margin: -1px;
    overflow: hidden;
    clip: rect(0, 0, 0, 0);
    white-space: nowrap;
    border: 0;
  }
  .card-header {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 16px 16px 0 16px;
    font-size: 1.7em;
    font-weight: 600;
    line-height: 1.2;
    color: var(--ha-card-header-color, var(--primary-text-color));
  }
  .card-header ha-icon {
    --mdc-icon-size: 28px;
    color: var(--ffbb-accent-color, #ff6b00);
  }
  .card-header-title {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .card-warning {
    padding: 16px;
    color: var(--warning-color, #ffa600);
  }
  .container {
    position: relative;
    padding: 14px 16px;
  }
  .watermark {
    position: absolute;
    top: -10%;
    width: 60%;
    max-width: 210px;
    opacity: 0.12;
    pointer-events: none;
    z-index: 0;
    border-radius: 24%;
    -webkit-mask-image: radial-gradient(
      ellipse at center,
      rgba(0, 0, 0, 1) 20%,
      rgba(0, 0, 0, 0) 70%
    );
    mask-image: radial-gradient(
      ellipse at center,
      rgba(0, 0, 0, 1) 20%,
      rgba(0, 0, 0, 0) 70%
    );
  }
  .watermark-left {
    left: -7%;
  }
  .watermark-right {
    right: -7%;
  }
  .header {
    text-align: center;
    margin-bottom: 12px;
    position: relative;
    z-index: 1;
    color: var(--secondary-text-color);
  }
  .header-main {
    font-size: 0.92em;
    font-weight: 500;
    line-height: 1.3;
  }
  .header .poule {
    margin-left: 4px;
  }
  .header-round {
    margin-top: 3px;
    font-size: 0.95em;
    font-weight: 600;
    opacity: 0.85;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 5px;
  }
  .header-round.clickable-round {
    cursor: pointer;
    padding: 2px 8px;
    border-radius: 8px;
    background: var(--secondary-background-color, rgba(255, 255, 255, 0.06));
    transition: background 0.15s ease, color 0.15s ease;
  }
  .header-round.clickable-round:hover {
    background: var(--secondary-background-color, rgba(255, 255, 255, 0.16));
    color: var(--primary-text-color);
  }
  .round-cal-icon {
    --mdc-icon-size: 15px;
    color: var(--ffbb-accent-color, #ff6b00);
    transition: filter 0.15s ease;
  }
  .header-round.clickable-round:hover .round-cal-icon {
    filter: brightness(1.35);
  }
  .match-area {
    display: grid;
    /* The centre column width depends only on card width (never on match text
       content), so logos stay at the exact same x between played/upcoming/bye
       states while still yielding space on narrow multi-column cards. */
    grid-template-columns: minmax(0, 1fr) 144px minmax(0, 1fr);
    grid-template-columns: minmax(0, 1fr) clamp(118px, 38cqw, 144px) minmax(0, 1fr);
    align-items: start;
    position: relative;
    z-index: 1;
    margin: 4px 0 6px;
    row-gap: 6px;
  }
  .team-logo-cell {
    display: flex;
    align-items: center;
    justify-content: center;
  }
  .cell-left {
    grid-column: 1;
    grid-row: 1;
  }
  .cell-right {
    grid-column: 3;
    grid-row: 1;
  }
  .center-meta-wrapper {
    grid-column: 2;
    grid-row: 1;
    align-self: center;
    display: flex;
    align-items: center;
    justify-content: center;
    position: relative;
    padding: 0 14px;
    width: 100%;
    min-width: 0;
    box-sizing: border-box;
  }
  .center-meta {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    min-width: 100px;
    /* Takes the width of its content instead of shrinking to the (fixed)
       centre column: a wide score overflows it evenly on both sides, which
       does not move anything else. */
    flex: none;
    /* The tallest content (day + score + result badge, once a match is played)
       sets the height; every other state (upcoming, bye, live...) keeps it, so
       the card doesn't change height from one match to the next. */
    min-height: calc(4.3em + 28px);
    box-sizing: border-box;
    position: relative;
    text-align: center;
    user-select: none;
    padding: 4px 8px;
    border-radius: 12px;
    transition: background-color 0.15s ease, transform 0.15s ease;
  }
  .nav-chevron {
    cursor: pointer;
    /* Bigger glyph, and padding that widens the clickable/touchable area
       well beyond the glyph itself (48x48px box, the usual touch target). */
    --mdc-icon-size: 32px;
    padding: 8px;
    border-radius: 50%;
    -webkit-tap-highlight-color: transparent;
    color: var(--secondary-text-color);
    opacity: 0.75;
    transition: transform 0.15s ease, opacity 0.15s ease, color 0.15s ease;
    position: absolute;
    /* Above the centre block, which the wider touch area overlaps. */
    z-index: 1;
  }
  .nav-chevron-left {
    left: -26px;
  }
  .nav-chevron-right {
    right: -26px;
  }
  .nav-chevron:hover:not(.disabled) {
    opacity: 1;
    color: var(--ffbb-accent-color, #ff6b00);
    transform: scale(1.2);
  }
  .nav-chevron.disabled {
    opacity: 0.12;
    cursor: default;
    pointer-events: none;
  }
  /* align-self (not the inner align-items below) is what actually centres a
     one-line team name against a two-line one on the other side: with the
     grid's align-items: start, this item's own box only takes its content's
     height and sits at the top of shared row 2 -- align-self: center
     repositions that box within the row instead (row height still set by
     the taller two-line side). The inner align-items: center now matters
     too: .team-title reserves 2 lines of height even for a one-line name
     (see .team-title's min-height), so that name needs centering within
     its own now-taller box, not just top-aligned inside it. */
  .team-name-cell {
    display: flex;
    align-self: center;
    align-items: center;
    justify-content: center;
    padding: 0 4px;
  }
  .name-left {
    grid-column: 1;
    grid-row: 2;
  }
  .name-right {
    grid-column: 3;
    grid-row: 2;
  }
  .team-title {
    font-size: 1em;
    font-weight: 600;
    line-height: 1.25;
    overflow: hidden;
    text-overflow: ellipsis;
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    text-align: center;
    /* Always reserve the space for 2 lines (line-height 1.25 x 2), even for
       a one-line name, so row 2's height -- and the whole card's vertical
       size -- stays constant match to match instead of shrinking/growing
       with how long the two team names happen to be. */
    min-height: 2.5em;
  }
  .team-rank-cell {
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 0 4px;
  }
  .rank-left {
    grid-column: 1;
    grid-row: 3;
  }
  .rank-right {
    grid-column: 3;
    grid-row: 3;
  }
  .rank-badge {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 42px;
    height: 20px;
    box-sizing: border-box;
    white-space: nowrap;
    font-size: 0.9em;
    font-weight: 700;
    padding: 0;
    border-radius: 10px;
    background: var(--secondary-background-color, rgba(127, 127, 127, 0.14));
    border: 1px solid var(--divider-color, rgba(127, 127, 127, 0.28));
    color: var(--primary-text-color);
    line-height: 1;
    transition: transform 0.15s ease, background 0.15s ease, border-color 0.15s ease, color 0.15s ease, box-shadow 0.15s ease;
  }
  .rank-badge.rank-gold {
    background: rgba(241, 184, 21, 0.14);
    border: 1.5px solid #d49809;
    color: #b88200;
    color: color-mix(in srgb, #c98a00 65%, var(--primary-text-color));
    box-shadow: 0 0 6px rgba(241, 184, 21, 0.25);
  }
  .rank-badge.rank-silver {
    background: rgba(154, 166, 178, 0.16);
    border: 1.5px solid #9aa6b2;
    color: #6b7480;
    color: color-mix(in srgb, #8a94a0 65%, var(--primary-text-color));
    box-shadow: 0 0 6px rgba(154, 166, 178, 0.2);
  }
  .rank-badge.rank-bronze {
    background: rgba(205, 127, 50, 0.14);
    border: 1.5px solid #cd7f32;
    color: #a8581a;
    color: color-mix(in srgb, #c46d29 70%, var(--primary-text-color));
    box-shadow: 0 0 6px rgba(205, 127, 50, 0.2);
  }
  .rank-badge.rank-solid {
    border: none;
    background: var(--secondary-background-color, rgba(127, 127, 127, 0.18));
    background: color-mix(in srgb, var(--primary-text-color, #888888) 14%, transparent);
    color: var(--primary-text-color);
  }
  .rank-badge.rank-solid.rank-gold {
    background: linear-gradient(135deg, #ffd753 0%, #d49809 50%, #f5c430 100%);
    color: #1a1a1a;
    box-shadow: 0 2px 6px rgba(212, 152, 9, 0.4), inset 0 1px 1px rgba(255, 255, 255, 0.5);
  }
  .rank-badge.rank-solid.rank-silver {
    background: linear-gradient(135deg, #f0f3f6 0%, #9aa6b2 50%, #dce2e8 100%);
    color: #1a1a1a;
    box-shadow: 0 2px 6px rgba(154, 166, 178, 0.35), inset 0 1px 1px rgba(255, 255, 255, 0.6);
  }
  .rank-badge.rank-solid.rank-bronze {
    background: linear-gradient(135deg, #e89b5c 0%, #a8581a 50%, #d98642 100%);
    color: #ffffff;
    box-shadow: 0 2px 6px rgba(168, 88, 26, 0.4), inset 0 1px 1px rgba(255, 255, 255, 0.35);
  }
  .rank-badge.clickable-badge {
    cursor: pointer;
  }
  .rank-badge.clickable-badge:hover {
    transform: scale(1.08);
  }
  .rank-badge:not(.rank-solid):not(.rank-gold):not(.rank-silver):not(.rank-bronze).clickable-badge:hover {
    background: var(--ffbb-accent-color, #ff6b00);
    border-color: var(--ffbb-accent-color, #ff6b00);
    color: #ffffff;
  }
  .rank-badge:not(.rank-solid).rank-gold.clickable-badge:hover {
    background: rgba(255, 215, 0, 0.24);
    box-shadow: 0 0 10px rgba(241, 184, 21, 0.45);
  }
  .rank-badge:not(.rank-solid).rank-silver.clickable-badge:hover {
    background: rgba(220, 227, 235, 0.24);
    box-shadow: 0 0 10px rgba(192, 199, 208, 0.4);
  }
  .rank-badge:not(.rank-solid).rank-bronze.clickable-badge:hover {
    background: rgba(205, 127, 50, 0.24);
    box-shadow: 0 0 10px rgba(205, 127, 50, 0.4);
  }
  .rank-badge.rank-solid.clickable-badge:hover {
    filter: brightness(1.15);
  }
  .rank-badge.rank-solid:not(.rank-gold):not(.rank-silver):not(.rank-bronze).clickable-badge:hover {
    background: var(--ffbb-accent-color, #ff6b00);
    color: #ffffff;
  }
  .logo-box {
    background-color: #ffffff;
    display: flex;
    align-items: center;
    justify-content: center;
    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.18);
    margin-bottom: 0;
    box-sizing: border-box;
    transition: transform 0.15s ease, box-shadow 0.15s ease;
  }
  .logo-box-small {
    width: 56px;
    height: 56px;
    width: min(56px, var(--ffbb-logo-cap, 56px));
    height: min(56px, var(--ffbb-logo-cap, 56px));
    border-radius: 19.5%;
    padding: 4px;
  }
  .logo-box-medium {
    width: 72px;
    height: 72px;
    width: min(72px, var(--ffbb-logo-cap, 72px));
    height: min(72px, var(--ffbb-logo-cap, 72px));
    border-radius: 19.5%;
    padding: 6px;
    padding: clamp(4px, 1.6cqw, 6px);
  }
  .logo-box-large {
    width: 104px;
    height: 104px;
    width: min(104px, var(--ffbb-logo-cap, 104px));
    height: min(104px, var(--ffbb-logo-cap, 104px));
    border-radius: 19.5%;
    padding: 8px;
    padding: clamp(5px, 2cqw, 8px);
  }
  .logo-box-extra_large {
    width: 136px;
    height: 136px;
    width: min(136px, var(--ffbb-logo-cap, 136px));
    height: min(136px, var(--ffbb-logo-cap, 136px));
    border-radius: 19.5%;
    padding: 10px;
    padding: clamp(5px, 2.2cqw, 10px);
  }
  .logo {
    max-width: 100%;
    max-height: 100%;
    object-fit: contain;
  }
  .match-day {
    font-size: 1.05em;
    font-weight: 600;
    color: var(--secondary-text-color);
    text-transform: capitalize;
    transition: color 0.15s ease;
  }
  .match-time {
    font-size: 1.7em;
    font-weight: 800;
    letter-spacing: -0.5px;
    line-height: 1.15;
    margin-top: 2px;
    transition: color 0.15s ease;
  }
  /* One fixed-height row shared by the time (upcoming / bye) and the score
     (played), so the date above it sits at the same place in every state. */
  .match-main {
    display: flex;
    align-items: center;
    justify-content: center;
    height: 2.2em;
    margin-top: 2px;
  }
  .match-main .match-time {
    margin-top: 0;
  }
  .score-display {
    /* The score is NEVER split over two lines, whatever the width of the
       centre column (it is fixed, see .match-area). */
    white-space: nowrap;
    font-size: 2em;
    font-weight: 800;
    line-height: 1;
    letter-spacing: 1px;
    margin-bottom: 0;
  }
  /* My own score reads at a glance: bold + the card's accent color. The
     opponent's stays visibly secondary (lighter weight, muted color) so
     the two numbers are never confused at a quick glance. */
  .score-mine {
    color: var(--ffbb-accent-color, #ff6b00);
    font-weight: 900;
  }
  .score-theirs {
    color: var(--primary-text-color, #fff);
    font-weight: 600;
  }
  .score-sep {
    color: var(--secondary-text-color);
    font-weight: 400;
    opacity: 0.55;
    margin: 0 1px;
  }
  .badge {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    font-size: 0.92em;
    font-weight: 800;
    padding: 5px 14px;
    border-radius: 13px;
    text-transform: uppercase;
    margin-top: 6px;
    line-height: 1;
    letter-spacing: 0.6px;
  }
  .badge-live {
    background-color: var(--error-color, #db4437);
    color: #ffffff;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 6px 14px;
    line-height: 1.1;
    box-shadow: 0 0 10px rgba(219, 68, 55, 0.45);
  }
  .live-dot {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background-color: #ffffff;
    display: inline-block;
    animation: live-pulse 1.4s infinite ease-in-out;
  }
  @keyframes live-pulse {
    0%, 100% {
      opacity: 1;
      transform: scale(1);
    }
    50% {
      opacity: 0.3;
      transform: scale(0.75);
    }
  }
  /* The pulsing dot never stops on its own: people who asked their system
     to reduce motion get a steady dot (the badge still says "Live"). */
  @media (prefers-reduced-motion: reduce) {
    .live-dot {
      animation: none;
    }
    .badge-gameday {
      animation: none;
    }
  }
  .live-clock {
    font-size: 0.9em;
    font-weight: 600;
    color: var(--secondary-text-color);
    margin-top: 5px;
    text-align: center;
    letter-spacing: 0.2px;
  }
  .badge-gameday {
    background-color: rgba(255, 107, 0, 0.12);
    background-color: color-mix(in srgb, var(--ffbb-accent-color, #ff6b00) 14%, transparent);
    border: 1.5px solid var(--ffbb-accent-color, #ff6b00);
    color: var(--ffbb-accent-color, #ff6b00);
    animation: gamedayPulse 2.5s infinite ease-in-out;
  }
  @keyframes gamedayPulse {
    0%, 100% {
      opacity: 1;
      box-shadow: 0 0 0 transparent;
    }
    50% {
      opacity: 0.85;
      box-shadow: 0 0 10px color-mix(in srgb, var(--ffbb-accent-color, #ff6b00) 35%, transparent);
    }
  }
  .badge-win {
    background-color: #2e7d32;
    color: #ffffff;
  }
  .badge-loss {
    background-color: #c62828;
    color: #ffffff;
  }
  .badge-draw {
    background-color: #616161;
    color: #ffffff;
  }
  .badge-postponed {
    background-color: #ef6c00;
    color: #ffffff;
  }
  .badge-pending {
    background-color: #546e7a;
    color: #ffffff;
  }
  .badge-gameday,
  .badge-postponed,
  .badge-pending,
  .badge-win,
  .badge-loss,
  .badge-draw {
    position: absolute;
    top: 100%;
    left: 50%;
    transform: translateX(-50%);
    margin-top: 8px;
    white-space: nowrap;
  }
  /* "Result pending" is the longest badge: on two balanced lines
     ("RESULT / PENDING", "RÉSULTAT / EN ATTENTE") it no longer runs into the
     team names on either side. */
  .badge-pending {
    white-space: normal;
    width: max-content;
    max-width: 7.6em;
    text-align: center;
    text-wrap: balance;
    line-height: 1.2;
    padding: 5px 12px;
  }
  .footer-form {
    margin: 10px 0 12px;
    text-align: center;
    font-size: 0.95em;
    color: var(--secondary-text-color);
    position: relative;
    z-index: 1;
    transition: color 0.15s ease;
  }
  .footer-form.clickable:hover {
    color: var(--primary-text-color);
  }
  .footer-form.clickable:hover .form-sequence:not(.form-sequence-colored) {
    color: var(--ffbb-accent-color, #ff6b00);
  }
  .form-label {
    margin-right: 0;
  }
  .form-sequence {
    font-weight: 700;
    letter-spacing: 3px;
    color: var(--primary-text-color);
    transition: color 0.15s ease;
  }
  .form-char-win {
    color: var(--success-color, #43a047);
  }
  .form-char-loss {
    color: var(--error-color, #e53935);
  }
  .form-char-draw {
    color: var(--secondary-text-color, #9e9e9e);
  }
  .form-sep {
    color: var(--secondary-text-color);
    opacity: 0.55;
  }
  .form-sequence-badges {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    letter-spacing: 0;
    vertical-align: middle;
  }
  .form-badge-chip {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 20px;
    height: 20px;
    line-height: 1;
    letter-spacing: 0;
    border-radius: 5px;
    font-weight: 800;
    font-size: 0.85em;
  }
  .form-streak-sep {
    margin-left: 6px;
    color: var(--primary-text-color);
    opacity: 0.9;
    font-size: 1.15em;
    line-height: 1;
    font-weight: 900;
    vertical-align: middle;
  }
  .form-streak {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    height: 20px;
    padding: 0 7px;
    margin-left: 6px;
    border-radius: 5px;
    background: var(--secondary-background-color, rgba(127, 127, 127, 0.16));
    color: var(--primary-text-color);
    font-weight: 700;
    font-size: 0.85em;
    line-height: 1;
    vertical-align: middle;
  }
  .form-preview-tag {
    margin-left: 4px;
    opacity: 0.6;
  }
  .footer-venue {
    border-top: 1px solid var(--divider-color, rgba(255, 255, 255, 0.1));
    padding-top: 10px;
    margin-top: 6px;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 0.85em;
    font-weight: 500;
    position: relative;
    z-index: 1;
    color: var(--secondary-text-color);
    text-align: center;
  }
  /* Same size as a real venue row, nothing visible: it only holds the place
     when this match has no gym, so the card keeps its height. */
  .footer-venue-empty {
    border-top-color: transparent;
    pointer-events: none;
  }
  .footer-venue-empty .venue-info {
    visibility: hidden;
  }
  .venue-info {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 5px;
    max-width: 90%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .venue-info ha-icon {
    --mdc-icon-size: 16px;
  }
  .clickable {
    cursor: pointer;
  }
  .header-round:focus-visible,
  .logo-box:focus-visible,
  .nav-chevron:focus-visible,
  .center-meta:focus-visible,
  .rank-badge:focus-visible,
  .footer-form:focus-visible,
  .footer-venue:focus-visible,
  .modal-close-btn:focus-visible,
  .modal-body:focus-visible,
  .calendar-row:focus-visible {
    outline: 2px solid var(--ffbb-accent-color, #ff6b00);
    outline-offset: 2px;
  }
  .logo-box.clickable:hover {
    transform: scale(1.05);
    box-shadow: 0 4px 12px rgba(0, 0, 0, 0.28);
  }
  .center-meta.clickable:hover {
    background-color: var(--secondary-background-color, rgba(255, 255, 255, 0.08));
  }
  .center-meta.clickable:hover .match-day {
    color: var(--primary-text-color);
  }
  .center-meta.clickable:hover .match-time {
    color: var(--ffbb-accent-color, #ff6b00);
  }
  .center-meta.clickable:active {
    transform: scale(0.97);
  }
  .footer-venue.clickable:hover .venue-text {
    color: var(--primary-text-color);
  }
  .footer-venue.clickable:hover ha-icon {
    color: var(--ffbb-accent-color, #ff6b00);
    transform: scale(1.08);
  }
  .modal-backdrop {
    position: absolute;
    inset: 0;
    background: rgba(0, 0, 0, 0.72);
    backdrop-filter: blur(2px);
    z-index: 20;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 12px;
    animation: fadeIn 0.2s ease;
  }
  .modal-card {
    background: var(--card-background-color, #1c1c1e);
    border: 1px solid var(--divider-color, rgba(255, 255, 255, 0.12));
    border-radius: 16px;
    width: 100%;
    max-height: 100%;
    overflow: hidden;
    display: flex;
    flex-direction: column;
    box-shadow: 0 8px 32px rgba(0, 0, 0, 0.5);
  }
  .modal-card:focus {
    outline: none;
  }
  .modal-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 12px 16px 8px;
    border-bottom: 1px solid var(--divider-color, rgba(255, 255, 255, 0.08));
  }
  .modal-title {
    display: flex;
    align-items: center;
    gap: 8px;
    font-weight: 700;
    font-size: 1.05em;
    color: var(--primary-text-color);
  }
  .modal-title ha-icon {
    color: var(--ffbb-accent-color, #ff6b00);
    --mdc-icon-size: 20px;
  }
  .modal-close-btn {
    cursor: pointer;
    opacity: 0.7;
    transition: opacity 0.15s ease;
  }
  .modal-close-btn:hover {
    opacity: 1;
  }
  .modal-subtitle {
    padding: 2px 16px 4px;
    font-size: 0.82em;
    color: var(--secondary-text-color);
  }
  .modal-body {
    padding: 4px 16px 12px;
    padding: 4px clamp(10px, 3.8cqw, 16px) 12px;
    overflow: auto;
    -webkit-overflow-scrolling: touch;
    scrollbar-width: thin;
    scrollbar-color: rgba(255, 255, 255, 0.25) transparent;
  }
  .modal-body::-webkit-scrollbar {
    width: 6px;
    height: 6px;
  }
  .modal-body::-webkit-scrollbar-track {
    background: transparent;
  }
  .modal-body::-webkit-scrollbar-thumb {
    background: rgba(255, 255, 255, 0.2);
    border-radius: 3px;
  }
  .modal-body::-webkit-scrollbar-thumb:hover {
    background: rgba(255, 255, 255, 0.35);
  }
  .standings-table {
    width: 100%;
    border-collapse: collapse;
  }
  .modal-card .standings-table {
    font-size: 0.85em;
  }
  .standings-table th {
    text-align: center;
    padding: 6px 4px;
    color: var(--secondary-text-color);
    font-weight: 600;
    border-bottom: 1px solid var(--divider-color, rgba(255, 255, 255, 0.1));
  }
  .standings-table td {
    padding: 4px 4px;
    text-align: center;
  }
  .standings-table .col-team {
    text-align: left;
    max-width: 140px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .standings-table .pos-cell {
    font-weight: 700;
  }
  .standings-table .pts-cell {
    font-weight: 700;
    color: var(--ffbb-accent-color, #ff6b00);
  }
  .standings-table tr.highlight-row {
    background: var(--secondary-background-color, rgba(255, 255, 255, 0.08));
    font-weight: 700;
  }
  /* My own team (not the opponent, who only gets the grey highlight above):
     position and name in the accent colour, in the standings popup and in
     the standings blocks. The other columns keep the normal text
     colour so the (already accent-coloured) points column still stands out. */
  .standings-table tr.my-team-row .pos-cell,
  .standings-table tr.my-team-row .col-team {
    color: var(--ffbb-accent-color, #ff6b00);
  }
  .form-modal-content {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 16px;
    padding-top: 14px;
  }
  .form-badges-container {
    display: flex;
    gap: 10px;
    gap: clamp(5px, 2cqw, 10px);
    flex-wrap: nowrap;
    justify-content: center;
    width: 100%;
  }
  /* The pills reuse .badge-win/.badge-loss/.badge-draw for their colours.
     Cancel the absolute positioning those classes get for the centre badge,
     otherwise every pill is stacked/clipped outside the popup. */
  .form-badge-pill.badge-win,
  .form-badge-pill.badge-loss,
  .form-badge-pill.badge-draw {
    position: static;
    top: auto;
    left: auto;
    transform: none;
    margin-top: 0;
    white-space: normal;
  }
  .form-badge-pill {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    flex: 0 1 74px;
    min-width: 0;
    min-height: 72px;
    min-height: clamp(56px, 18cqw, 72px);
    padding: 8px 10px;
    padding: clamp(6px, 2cqw, 8px) clamp(3px, 1.5cqw, 10px);
    border-radius: 14px;
    border-radius: clamp(10px, 3.5cqw, 14px);
    box-sizing: border-box;
  }
  .pill-char {
    font-size: 2em;
    font-size: clamp(1.35em, 5.2cqw, 2em);
    font-weight: 800;
    line-height: 1;
  }
  .pill-label {
    font-size: 0.9em;
    font-size: clamp(0.68em, 2.5cqw, 0.9em);
    font-weight: 600;
    margin-top: 4px;
    text-transform: capitalize;
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .form-streak-box {
    font-size: 0.9em;
    color: var(--secondary-text-color);
    background: var(--secondary-background-color, rgba(255, 255, 255, 0.05));
    padding: 6px 14px;
    border-radius: 20px;
  }
  .streak-val {
    color: var(--primary-text-color);
    margin-left: 0;
  }
  .calendar-list {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .calendar-row {
    display: grid;
    grid-template-columns: 42px 1fr auto;
    align-items: center;
    gap: 8px;
    padding: 3px 8px;
    min-height: 44px;
    box-sizing: border-box;
    border-radius: 8px;
    background: var(--secondary-background-color, rgba(255, 255, 255, 0.04));
    cursor: pointer;
    user-select: none;
    transition: background 0.15s ease, transform 0.1s ease;
    border-left: 3px solid transparent;
  }
  .calendar-row:hover {
    background: var(--secondary-background-color, rgba(255, 255, 255, 0.12));
    transform: translateX(2px);
  }
  .calendar-row.highlight-row {
    background: var(--secondary-background-color, rgba(255, 255, 255, 0.08));
    border-left: 3px solid rgba(255, 255, 255, 0.18);
  }
  .calendar-row.next-match-row {
    border-left: 3px solid var(--ffbb-accent-color, #ff6b00);
    background: var(--secondary-background-color, rgba(255, 255, 255, 0.12));
  }
  .calendar-col-round {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 2px;
  }
  .cal-round-tag {
    font-size: 0.78em;
    font-weight: 700;
    color: var(--secondary-text-color);
    line-height: 1;
  }
  .cal-team.bye-text {
    font-weight: 600;
    color: var(--primary-text-color);
  }
  .cal-venue-pill {
    font-size: 0.65em;
    font-weight: 800;
    padding: 1px 3px;
    border-radius: 4px;
    line-height: 1;
    letter-spacing: 0.5px;
  }
  .pill-dom {
    background: rgba(46, 125, 50, 0.18);
    color: #2e7d32;
    color: color-mix(in srgb, #2e7d32 65%, var(--primary-text-color));
  }
  .pill-ext {
    background: var(--secondary-background-color, rgba(127, 127, 127, 0.12));
    color: var(--secondary-text-color);
  }
  .calendar-col-teams {
    display: flex;
    flex-direction: column;
    gap: 2px;
    overflow: hidden;
  }
  .cal-team-line {
    display: flex;
    align-items: center;
    gap: 6px;
    overflow: hidden;
  }
  .cal-mini-logo {
    width: 22px;
    height: 22px;
    border-radius: 50%;
    object-fit: contain;
    flex-shrink: 0;
    background: #ffffff;
    padding: 1px;
    box-sizing: border-box;
  }
  .cal-team {
    font-size: 0.84em;
    line-height: 1.2;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .cal-team.my-team-text {
    font-weight: 700;
    color: var(--ffbb-accent-color, #ff6b00);
  }
  .calendar-col-meta {
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    align-items: flex-end;
    align-self: stretch;
    text-align: right;
    min-width: 58px;
    padding: 4px 0;
    box-sizing: border-box;
  }
  .calendar-col-meta > :only-child {
    margin: auto 0;
  }
  .cal-score {
    font-weight: 800;
    font-size: 1.25em;
    color: var(--primary-text-color);
    line-height: 1;
    letter-spacing: 0.5px;
  }
  .cal-date {
    font-size: 0.84em;
    font-weight: 700;
    color: var(--secondary-text-color);
    line-height: 1.2;
    margin-top: 2px;
  }
  .cal-time {
    font-size: 0.9em;
    font-weight: 600;
    line-height: 1.2;
  }
  .cal-pending {
    font-size: 0.72em;
    font-weight: 600;
    line-height: 1.2;
    color: #546e7a;
  }
  .modal-empty-text {
    text-align: center;
    padding: 16px;
    color: var(--secondary-text-color);
    font-style: italic;
  }
  @keyframes fadeIn {
    from { opacity: 0; }
    to { opacity: 1; }
  }

  /* Compact mobile match card layouts (fixed 64px row + optional 30px footer) */
  .compact-match-card {
    overflow: hidden;
  }
  .compact-main {
    height: 64px;
    padding: 0 5px;
    box-sizing: border-box;
    display: flex;
    align-items: center;
    gap: 4px;
    position: relative;
  }
  .compact-chevron {
    width: 22px;
    height: 36px;
    border-radius: 8px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    cursor: pointer;
    color: var(--secondary-text-color);
    background: transparent;
    --mdc-icon-size: 20px;
    transition: color 0.15s ease, background-color 0.15s ease;
  }
  .compact-chevron:hover:not(.disabled) {
    color: var(--ffbb-accent-color, #ff6b00);
    background: rgba(127, 127, 127, 0.12);
  }
  .compact-chevron.disabled {
    opacity: 0.28;
    cursor: default;
    pointer-events: none;
  }
  .compact-vs-grid {
    flex: 1 1 auto;
    min-width: 0;
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
    align-items: center;
    gap: 6px;
  }
  .compact-side {
    min-width: 0;
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .compact-side-right {
    justify-content: flex-end;
    text-align: right;
  }
  .compact-logo-box {
    background: #ffffff;
    border-radius: 22%;
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    box-sizing: border-box;
    box-shadow: 0 1px 4px rgba(0, 0, 0, 0.22);
    transition: transform 0.15s ease;
  }
  .compact-logo-box.clickable {
    cursor: pointer;
  }
  .compact-logo-box.clickable:hover {
    transform: scale(1.06);
  }
  .compact-symmetric .compact-logo-box {
    width: 48px;
    height: 48px;
    padding: 4px;
  }
  .compact-aligned .compact-logo-box {
    width: 24px;
    height: 24px;
    padding: 2px;
    border-radius: 24%;
  }
  .compact-team-name {
    font-size: 0.88em;
    font-weight: 600;
    line-height: 15px;
    color: var(--primary-text-color);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    min-width: 0;
  }
  .compact-symmetric .compact-team-name {
    display: -webkit-box;
    -webkit-line-clamp: 3;
    -webkit-box-orient: vertical;
    white-space: normal;
    line-height: 13px;
    max-height: 39px;
  }
  .compact-team-name.is-opponent {
    font-weight: 500;
    color: var(--secondary-text-color);
  }
  .compact-center-meta {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    text-align: center;
    flex-shrink: 0;
    padding: 0 6px;
    gap: 1px;
    border-radius: 8px;
    transition: background-color 0.15s ease;
  }
  .compact-center-meta.clickable,
  .compact-aligned-right.clickable,
  .compact-aligned.clickable {
    cursor: pointer;
  }
  .compact-center-meta.clickable:hover,
  .compact-aligned-right.clickable:hover {
    background: var(--secondary-background-color, rgba(127, 127, 127, 0.1));
  }
  .compact-meta-top {
    height: 13px;
    line-height: 13px;
    font-size: 0.76em;
    font-weight: 700;
    color: var(--secondary-text-color);
    white-space: nowrap;
    display: inline-flex;
    align-items: center;
    gap: 4px;
  }
  .compact-meta-main {
    height: 22px;
    line-height: 22px;
    font-size: 1.3em;
    font-weight: 800;
    font-variant-numeric: tabular-nums;
    color: var(--primary-text-color);
    white-space: nowrap;
  }
  .compact-meta-bottom {
    height: 15px;
    line-height: 15px;
    font-size: 0.76em;
    font-weight: 600;
    color: var(--secondary-text-color);
    white-space: nowrap;
    text-transform: capitalize;
  }
  .compact-date-accent {
    color: var(--ffbb-accent-color, #ff6b00);
  }
  .compact-res-win {
    color: var(--success-color, #43a047);
  }
  .compact-res-loss {
    color: var(--error-color, #db4437);
  }
  .compact-res-draw,
  .compact-status-warn {
    color: var(--warning-color, #ffa600);
  }
  .compact-res-badge,
  .compact-res-badge.badge-win,
  .compact-res-badge.badge-loss,
  .compact-res-badge.badge-draw,
  .compact-res-badge.badge-gameday,
  .compact-res-badge.badge-postponed,
  .compact-res-badge.badge-pending,
  .compact-res-badge.badge-live {
    position: static;
    top: auto;
    left: auto;
    transform: none;
    display: inline-flex;
    align-items: center;
    gap: 4px;
    width: auto;
    max-width: none;
    font-size: 0.64em;
    padding: 2px 6.5px;
    margin: 1px 0 0;
    line-height: 1.15;
    letter-spacing: 0.42px;
    white-space: nowrap;
  }
  .compact-res-badge.badge-live .live-dot {
    width: 5px;
    height: 5px;
  }
  .compact-live-label {
    color: #ef5350;
    display: inline-flex;
    align-items: center;
    gap: 4px;
  }
  .compact-live-label .live-dot {
    width: 6px;
    height: 6px;
    background: #ef5350;
  }
  .compact-aligned {
    gap: 4px;
  }
  .compact-status-stripe {
    position: absolute;
    left: 0;
    top: 9px;
    bottom: 9px;
    width: 3px;
    border-radius: 0 3px 3px 0;
    background: var(--ffbb-accent-color, #ff6b00);
  }
  .compact-status-stripe.stripe-win {
    background: var(--success-color, #43a047);
  }
  .compact-status-stripe.stripe-loss {
    background: var(--error-color, #db4437);
  }
  .compact-status-stripe.stripe-live {
    background: #ef5350;
  }
  .compact-status-stripe.stripe-muted {
    background: var(--secondary-text-color, #9b9b9b);
  }
  .compact-aligned-teams {
    flex: 1 1 auto;
    min-width: 0;
    display: flex;
    flex-direction: column;
    justify-content: center;
    gap: 4px;
  }
  .compact-aligned-row {
    height: 24px;
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
  }
  .compact-aligned-row .compact-team-name {
    font-size: 0.94em;
  }
  .compact-aligned-right {
    flex-shrink: 0;
    display: flex;
    align-items: center;
    gap: 14px;
    padding: 2px 0;
    border-radius: 8px;
  }
  .compact-aligned-meta {
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    justify-content: center;
    gap: 1px;
    text-align: right;
  }
  .compact-aligned-meta.is-post {
    gap: 7px;
  }
  .compact-aligned-scores {
    display: flex;
    flex-direction: column;
    justify-content: center;
    align-items: flex-end;
    gap: 4px;
    font-variant-numeric: tabular-nums;
  }
  .compact-score-num {
    height: 24px;
    line-height: 24px;
    font-size: 1.3em;
    font-weight: 600;
    color: var(--primary-text-color);
  }
  .compact-score-num.score-mine {
    color: var(--ffbb-accent-color, #ff6b00);
    font-weight: 900;
  }
  .compact-footer {
    height: 30px;
    padding: 0 31px;
    box-sizing: border-box;
    border-top: 1px solid var(--divider-color, rgba(255, 255, 255, 0.1));
    display: grid;
    grid-template-columns: 46.5% minmax(0, 1fr) auto;
    align-items: center;
    gap: 8px;
    font-size: 0.78em;
  }
  .compact-footer-left {
    display: flex;
    align-items: center;
    gap: clamp(8px, 3vw, 24px);
    min-width: 0;
    justify-self: start;
  }
  .compact-footer-right {
    display: flex;
    align-items: center;
    justify-self: end;
  }
  .compact-footer .rank-badge {
    height: 20px;
    line-height: 18px;
    padding: 0 7px;
    font-size: 0.92em;
    margin: 0;
    box-sizing: border-box;
  }
  .compact-form-pill {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 3px;
    padding: 0 8px;
    box-sizing: border-box;
    height: 20px;
    border-radius: 6px;
    background: var(--secondary-background-color, rgba(127, 127, 127, 0.12));
    color: var(--secondary-text-color);
    font-weight: 700;
    cursor: pointer;
    transition: background-color 0.15s ease;
  }
  .compact-form-pill.is-badges {
    background: transparent;
    padding: 0;
    gap: 4px;
  }
  .compact-form-pill:hover {
    filter: brightness(1.12);
  }
  .compact-form-sep {
    opacity: 0.45;
  }
  .compact-form-chip {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 17px;
    height: 17px;
    border-radius: 4px;
    font-weight: 800;
    font-size: 0.88em;
  }
  .form-badge-chip.form-char-win,
  .compact-form-chip.form-char-win {
    background: rgba(67, 160, 71, 0.22);
    color: #81c784;
  }
  .form-badge-chip.form-char-loss,
  .compact-form-chip.form-char-loss {
    background: rgba(219, 68, 55, 0.22);
    color: #e57373;
  }
  .form-badge-chip.form-char-draw,
  .compact-form-chip.form-char-draw {
    background: rgba(255, 166, 0, 0.22);
    color: #ffb74d;
  }
  .form-badge-chip.form-char-plain,
  .compact-form-chip.form-char-plain {
    background: var(--secondary-background-color, rgba(127, 127, 127, 0.16));
    color: var(--primary-text-color);
    transition: color 0.15s ease;
  }
  .footer-form.clickable:hover .form-char-plain,
  .compact-form-pill:hover .form-char-plain {
    color: var(--ffbb-accent-color, #ff6b00);
  }
  .compact-venue {
    min-width: 0;
    max-width: 100%;
    justify-self: start;
    display: inline-flex;
    align-items: center;
    gap: 4px;
    font-weight: 500;
    color: var(--secondary-text-color);
    height: 20px;
  }
  .compact-venue.clickable {
    cursor: pointer;
  }
  .compact-venue.clickable:hover {
    color: var(--primary-text-color);
  }
  .compact-venue ha-icon {
    --mdc-icon-size: 14px;
    color: var(--secondary-text-color);
    flex-shrink: 0;
    transition: color 0.15s ease, transform 0.15s ease;
  }
  .compact-venue.clickable:hover ha-icon {
    color: var(--ffbb-accent-color, #ff6b00);
    transform: scale(1.08);
  }
  .compact-venue-text {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .compact-chevron:focus-visible,
  .compact-logo-box.clickable:focus-visible,
  .compact-center-meta.clickable:focus-visible,
  .compact-aligned-right.clickable:focus-visible,
  .compact-form-pill:focus-visible,
  .compact-venue.clickable:focus-visible {
    outline: 2px solid var(--ffbb-accent-color, #ff6b00);
    outline-offset: 1px;
  }
  .compact-modal-root .modal-backdrop {
    position: fixed;
    inset: 0;
    z-index: 999;
    padding: 16px;
  }
  .compact-modal-root .modal-card {
    max-width: 480px;
    max-height: min(82vh, 540px);
  }
`;var Co=["unknown","unavailable"];function xs(a,e){if($t(a))return!1;let t=M(e);return!!t&&M(a?.engagement_id)===t}function Ao(a){return a==null||a===""?"-":a}function ys(a){if(a==null||a==="")return"-";let e=Number(a);return Number.isFinite(e)?e>0?`+${e}`:String(e):a}function ws(a){let e=Number(a);return a==null||a===""||!Number.isFinite(e)||e===0?"":e>0?"diff-pos":"diff-neg"}var vs={matches:[{key:"table_played",fb:"J",full:"table_played_full",fullFb:"Games played",get:a=>a.played},{key:"table_wins",fb:"G",full:"table_wins_full",fullFb:"Wins",get:a=>a.wins??a.won},{key:"table_losses",fb:"P",full:"table_losses_full",fullFb:"Losses",get:a=>a.losses??a.lost},{key:"table_draws",fb:"N",full:"table_draws_full",fullFb:"Draws",get:a=>a.draws}],singles:[{key:"table_irregularities",fb:"I",full:"table_irregularities_full",fullFb:"Irregularities",get:a=>a.irregularities},{key:"table_penalties",fb:"P\xE9n.",full:"table_penalties_full",fullFb:"Penalties",get:a=>a.total_penalties},{key:"table_forfeits",fb:"For.",full:"table_forfeits_full",fullFb:"Forfeits",get:a=>a.forfeits},{key:"table_defaults",fb:"D\xE9f.",full:"table_defaults_full",fullFb:"Defaults",get:a=>a.defaults}],penalties:[{key:"table_referee",fb:"Arb",full:"table_referee_full",fullFb:"Referee penalties",get:a=>a.referee_penalties},{key:"table_coach",fb:"Ent",full:"table_coach_full",fullFb:"Coach penalties",get:a=>a.coach_penalties}],points:[{key:"table_scored",fb:"M",full:"table_scored_full",fullFb:"Points scored",get:a=>a.points_for},{key:"table_conceded",fb:"E",full:"table_conceded_full",fullFb:"Points conceded",get:a=>a.points_against},{key:"table_diff",fb:"D",full:"table_diff_full",fullFb:"Points difference",get:a=>a.points_diff,signed:!0}]};function la(a,e=!0){if(!e)return d;let t=U(a)||A;return r`
    <img
      class="col-team-logo"
      src=${t}
      alt=""
      @error=${o=>{let n=o.target;n.src.endsWith(A)||(n.src=A)}}
    />
  `}function $t(a){return F(a?.team_name??a?.name)}function ca(a,e){return $t(a)?e("card.exempt","Bye"):a?.team_name||a?.name||"-"}function da({rows:a,teamId:e,displayTeamName:t,t:o,showLogos:n=!0}){let{matches:s,singles:i,penalties:c,points:l}=vs,u=p=>o(`card.${p.key}`,p.fb),g=p=>o(`card.${p.full}`,p.fullFb),h=p=>r`<th class="sub-head" scope="col"><abbr title=${g(p)}>${u(p)}</abbr></th>`,f=(p,_)=>{let m=p.get(_);return p.signed?r`<td class="num ${ws(m)}">${ys(m)}</td>`:r`<td class="num">${Ao(m)}</td>`};return r`
    <div class="standings-scroll">
      <table class="standings-table standings-table-detailed">
        <thead>
          <tr class="group-row">
            <th class="col-pos" rowspan="2" scope="col">#</th>
            <th class="col-team" rowspan="2" scope="col">${o("card.table_team","Team")}</th>
            <th class="single-head" rowspan="2" scope="col">${o("card.table_pts","Pts")}</th>
            <th class="group-head" colspan=${s.length} scope="colgroup">${o("card.table_group_matches","Games")}</th>
            ${i.map(p=>r`<th class="single-head" rowspan="2" scope="col" title=${g(p)}><abbr title=${g(p)}>${u(p)}</abbr></th>`)}
            <th class="group-head" colspan=${c.length} scope="colgroup">${o("card.table_group_penalties","Penalties")}</th>
            <th class="group-head" colspan=${l.length} scope="colgroup">${o("card.table_group_points","Points")}</th>
          </tr>
          <tr class="sub-row">
            ${s.map(h)}
            ${c.map(h)}
            ${l.map(h)}
          </tr>
        </thead>
        <tbody>
          ${a.map(p=>{let _=xs(p,e),m=_&&t?t:ca(p,o);return r`
              <tr class=${_?"highlight-row my-team-row":""}>
                <td class="pos-cell col-pos">${p.position||p.rank||"-"}</td>
                <td class="col-team">${la(p.logo_url,n)}<span>${m}</span></td>
                <td class="pts-cell">${Ao(p.points??p.pts)}</td>
                ${s.map(x=>f(x,p))}
                ${i.map(x=>f(x,p))}
                ${c.map(x=>f(x,p))}
                ${l.map(x=>f(x,p))}
              </tr>
            `})}
        </tbody>
      </table>
    </div>
  `}function Lo({standings:a,poule:e,competition:t,teamId:o,displayTeamName:n,accentColor:s,title:i,icon:c,compact:l,showLogos:u=!0,t:g}){let h=xt(a),f=e&&!Co.includes(e)?e:"",p=t&&!Co.includes(t)?t:"",_=i||g("card.standings_title","Standings"),m=c!==void 0?c:"mdi:format-list-numbered";return r`
    <ha-card class="standings-card ${l?"standings-compact":""}" style="--ffbb-accent-color: ${s};">
      <div class="standings-card-header">
        ${m?r`<ha-icon icon=${m}></ha-icon>`:d}
        <span>${_}${f?` \u2022 ${f}`:""}</span>
      </div>
      ${p?r`<div class="standings-card-subtitle">${p}</div>`:d}
      <div class="standings-card-body">
        ${h.length>0?da({rows:h,teamId:o,displayTeamName:n,t:g,showLogos:u}):r`<div class="standings-empty-text">${g("card.no_standings","No standings data available.")}</div>`}
      </div>
    </ha-card>
  `}var Eo=te`
  .standings-card {
    display: block;
    overflow: hidden;
  }
  .standings-card.standings-compact {
    margin-top: 12px;
  }
  .standings-card-header {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 14px 16px 4px;
    font-weight: 700;
    font-size: 1.05em;
    color: var(--primary-text-color);
  }
  .standings-card-header ha-icon {
    color: var(--ffbb-accent-color, #ff6b00);
    --mdc-icon-size: 20px;
  }
  /* Standing alone as the only card on the dashboard (display_mode
     "standings", compact === false), the title reads at the exact same
     size/weight as the match card's own header (.card-header in styles.js:
     1.7em, weight 600, 28px icon) instead of the smaller size used when
     this card sits under the match card ("both", compact === true). */
  .standings-card:not(.standings-compact) .standings-card-header {
    padding: 16px 16px 0 16px;
    font-size: 1.7em;
    font-weight: 600;
  }
  .standings-card:not(.standings-compact) .standings-card-header ha-icon {
    --mdc-icon-size: 28px;
  }
  .standings-card-subtitle {
    padding: 0 16px 6px;
    font-size: 0.82em;
    color: var(--secondary-text-color);
  }
  .standings-card-body {
    padding: 6px 8px 14px;
  }
  .standings-empty-text {
    text-align: center;
    padding: 16px;
    color: var(--secondary-text-color);
    font-style: italic;
  }

  /* ---- table layout --------------------------------------------------- */
  .standings-scroll {
    overflow-x: auto;
    -webkit-overflow-scrolling: touch;
  }
  /* Inside the standings modal, .modal-body is already the scroll container:
     keeping overflow-x: auto on .standings-scroll traps the horizontal
     scrollbar at the bottom of the full table (below the vertical fold).
     Letting .modal-body own both axes keeps the horizontal scrollbar visible
     at the bottom of the popup at all times. */
  .modal-body .standings-scroll {
    overflow-x: visible;
  }
  .standings-table-detailed {
    min-width: 560px;
    font-variant-numeric: tabular-nums;
  }
  /* Only when the card sits right under the match card (display_mode
     "both") do we shrink the table to match the popup's simple standings
     table (0.85em). Standing alone as the only card on the dashboard, it
     keeps a normal card's text size instead -- see the "compact" doc
     comment on renderStandingsBlock. */
  .standings-compact .standings-table-detailed {
    font-size: 0.85em;
  }
  .standings-table-detailed th {
    padding: 8px 6px 4px;
    color: var(--primary-text-color);
    font-weight: 700;
    font-size: 0.78em;
    text-transform: uppercase;
    letter-spacing: 0.02em;
    white-space: nowrap;
    border-bottom: none;
  }
  /* Not scoped to .standings-card: this must un-truncate the team name
     wherever the detailed table renders -- the standings card
     AND the popup opened from the rank badges (standings_popup_detailed) --
     so both look and behave identically (horizontal scroll via
     .standings-scroll, never wrapped, never an ellipsis).

     The compound selector (.standings-table.standings-table-detailed, both
     classes on the same <table>) is deliberate, not just
     ".standings-table-detailed .col-team": that has the SAME specificity
     (0,0,2,0) as the truncating base rule (.standings-table .col-team in
     styles.js), so it depends entirely on source order to win -- which, in
     practice, it did not (regression: this broke the standings card too,
     which the old .standings-card .standings-table .col-team selector,
     3 classes, had safely beaten on specificity alone regardless of order).
     Three class components here (.standings-table + .standings-table-detailed
     + .col-team) gives (0,0,3,0), reliably higher than the base rule's
     (0,0,2,0), independent of stylesheet order. */
  .standings-table.standings-table-detailed .col-team {
    text-align: left;
    min-width: 110px;
    max-width: none;
    white-space: nowrap;
    overflow: visible;
    text-overflow: clip;
  }
  /* Deliberately tiny and inline (not a flex layout on .col-team, which
     would fight the sticky/scroll positioning rules above and below this
     block): a 16px circle plus a small margin adds only ~2px to a
     ~29-31px detailed-table row, and 0px to a table using this same class
     elsewhere (styles.js's simple popup table) -- the point was adding
     logos without growing any row. Shared with that simple table via
     renderStandingsLogo() so both use one rule, not two that could drift. */
  /* Measured against real screenshots (popup: 27px row / 8px padding;
     detailed table: 31px row / 12px padding), both landed on ~19px of
     already-reserved text content height regardless of table -- 18px
     stays safely under that in both, so this grows the logo without
     growing either row. */
  .col-team-logo {
    width: 18px;
    height: 18px;
    border-radius: 50%;
    object-fit: contain;
    vertical-align: middle;
    margin-right: 4px;
    background: #ffffff;
    padding: 1px;
    box-sizing: border-box;
  }
  .standings-table-detailed .col-team,
  .standings-table-detailed .col-pos {
    position: sticky;
    background: var(--card-background-color, var(--ha-card-background, #fff));
    z-index: 1;
  }
  .standings-table-detailed .col-pos {
    left: 0;
    width: 28px;
    min-width: 28px;
    box-sizing: border-box;
  }
  .standings-table-detailed .col-team {
    left: 28px;
  }
  .standings-table-detailed tr.highlight-row .col-pos,
  .standings-table-detailed tr.highlight-row .col-team {
    background: var(--secondary-background-color, rgba(255, 255, 255, 0.08));
  }
  .standings-table-detailed .group-row th {
    border-bottom: 1px solid var(--divider-color, rgba(0, 0, 0, 0.12));
  }
  .standings-table-detailed .group-row th.group-head {
    border-bottom: 2px solid var(--ffbb-accent-color, #ff6b00);
  }
  .standings-table-detailed .group-head + .single-head,
  .standings-table-detailed .single-head + .group-head,
  .standings-table-detailed .group-head + .group-head {
    padding-left: 10px;
  }
  .standings-table-detailed .sub-row th {
    padding: 3px 6px 6px;
    font-size: 0.72em;
    font-weight: 600;
    color: var(--secondary-text-color);
    border-bottom: 1px solid var(--divider-color, rgba(0, 0, 0, 0.12));
  }
  .standings-table-detailed .sub-row abbr,
  .standings-table-detailed .single-head abbr {
    text-decoration: none;
    cursor: help;
  }
  .standings-table-detailed td {
    padding: 6px 4px;
    white-space: nowrap;
  }
  .standings-table-detailed .diff-pos {
    color: var(--success-color, #43a047);
  }
  .standings-table-detailed .diff-neg {
    color: var(--error-color, #e53935);
  }

  /* Narrow screens: keep team names on a single line, let the table scroll
     horizontally instead of shrinking/wrapping the column. */
  @media (max-width: 600px) {
    .standings-card-body {
      padding-left: 4px;
      padding-right: 4px;
    }
    .standings-table-detailed .col-team {
      font-size: 0.92em;
    }
  }
`;var To=["unknown","unavailable"];function Z(a){if(a==null||a===""||typeof a=="boolean")return null;let e=Number(a);return Number.isFinite(e)?e:null}function Mo(a,e){return a===null||e<=0?null:Math.round(a/e*10)/10}function $s({standings:a=null,rankAttributes:e=null,calendarMatches:t=null,teamId:o=null}={}){let n=Ae(a,o),s=Z(n?.played),i=Z(n?.wins??n?.won),c=Z(n?.losses??n?.lost),l=Z(n?.draws),u=Z(n?.points_for),g=Z(n?.points_against),h=Z(n?.points_diff);s===null&&(s=Z(e?.played)),i===null&&(i=Z(e?.won)),c===null&&(c=Z(e?.lost));let f=0,p=0,_=0,m=0,x=0,y=0,D=!1,N={played:0,wins:0,losses:0,draws:0},S={played:0,wins:0,losses:0,draws:0};if(Array.isArray(t))for(let k of t){if(!k||k.is_exempt||F(k.home_team)||F(k.away_team)||!k.is_played&&!k.score)continue;let{isHomeMyTeam:P}=Je(k,o),K=Xe(k.score,P),V=k.result==="win"||k.result==="loss"||k.result==="draw"?k.result:null;if(K){let z=Number(K.my),fe=Number(K.opponent);x+=z,y+=fe,D=!0,V||(V=z>fe?"win":z<fe?"loss":"draw")}if(!k.is_played&&!V)continue;f+=1;let ee=P?N:S;ee.played+=1,V==="win"?(p+=1,ee.wins+=1):V==="loss"?(_+=1,ee.losses+=1):V==="draw"&&(m+=1,ee.draws+=1)}let C=s??(f>0?f:0),E=i??(f>0?p:0),$=c??(f>0?_:0),b=l??(f>0?m:0),T=u??(D?x:null),R=g??(D?y:null),G=h??(T!==null&&R!==null?T-R:null),Q=C>0?Math.round(E/C*100):null,H=Mo(T,C),q=Mo(R,C),j=0,O=0;if(T!==null&&R!==null){let k=T+R;k>0&&(j=Math.round(T/k*100),O=100-j)}else j=T!==null&&T>0?100:0,O=R!==null&&R>0?100:0;return{hasData:C>0||T!==null||R!==null,played:C,wins:E,losses:$,draws:b,winRate:Q,pointsFor:T,pointsAgainst:R,pointsDiff:G,avgFor:H,avgAgainst:q,scoredRatio:j,concededRatio:O,home:N.played>0?N:null,away:S.played>0?S:null}}function Do(a,e){let t=a.toFixed(1);return e==="fr"?t.replace(".",","):t}function pa(a,e,t,o){return a.draws>0?`${a.wins}${e}-${a.draws}${o}-${a.losses}${t}`:`${a.wins}${e}-${a.losses}${t}`}var ks=42,No=2*Math.PI*ks;function ha({valueText:a,ratio:e,label:t,sublabel:o="",toneClass:n,accentValue:s=!1}){let i=Math.max(0,Math.min(100,e)),c=No.toFixed(2),l=((1-i/100)*No).toFixed(2);return r`
    <div class="stat-gauge ${n}">
      <div class="stat-ring-wrap">
        <svg class="stat-ring-svg" viewBox="0 0 100 100" aria-hidden="true">
          <circle class="stat-ring-track" cx="50" cy="50" r="42"></circle>
          <circle
            class="stat-ring-fill ${i<=0?"is-empty":""}"
            cx="50"
            cy="50"
            r="42"
            stroke-dasharray=${c}
            stroke-dashoffset=${l}
          ></circle>
        </svg>
        <div class="stat-ring-value ${s?"stat-value-accent":""}">${a}</div>
      </div>
      <div class="stat-gauge-label">${t}</div>
      ${o?r`<div class="stat-gauge-sublabel">${o}</div>`:d}
    </div>
  `}function Ro({standings:a,rankAttributes:e,calendarMatches:t,poule:o,competition:n,teamId:s,accentColor:i,title:c,icon:l,compact:u=!1,spaced:g=!1,showDetails:h=!0,coloredStats:f=!1,lang:p="en",t:_}){let m=$s({standings:a,rankAttributes:e,calendarMatches:t,teamId:s}),x=o&&!To.includes(o)?o:"",y=n&&!To.includes(n)?n:"",D=c||_("card.stats_title","Team stats"),N=l!==void 0?l:"mdi:chart-donut",S=_("card.form_letter_win","W"),C=_("card.form_letter_loss","L"),E=_("card.form_letter_draw","D"),$=m.played>0?`(${pa({played:m.played,wins:m.wins,losses:m.losses,draws:m.draws},S,C,E)})`:"",b=_("card.stats_per_game","/ Game"),T=h&&m.avgFor!==null?`(${Do(m.avgFor,p)} ${b})`:"",R=h&&m.avgAgainst!==null?`(${Do(m.avgAgainst,p)} ${b})`:"",G=!!(m.home||m.away),Q=m.home?pa(m.home,S,C,E):"-",H=m.away?pa(m.away,S,C,E):"-",q=p==="fr"?"\xA0:":":",j=G&&m.pointsDiff!==null,O=h&&(m.pointsDiff!==null||G),I=f?m.winRate!==null&&m.winRate>50?"stat-gauge-win-pos":m.winRate!==null&&m.winRate<50?"stat-gauge-win-neg":"stat-gauge-accent":"stat-gauge-accent";return r`
    <ha-card
      class="stats-card ${u?"stats-compact":""} ${g?"stats-spaced":""}"
      style="--ffbb-accent-color: ${i||"#ff6b00"};"
    >
      <div class="stats-card-header">
        ${N?r`<ha-icon icon=${N}></ha-icon>`:d}
        <span>${D}${x?` \u2022 ${x}`:""}</span>
      </div>
      ${y?r`<div class="stats-card-subtitle">${y}</div>`:d}
      <div class="stats-card-body">
        <div class="stats-card-surface">
          ${m.hasData?r`
                <div class="stats-rings-grid">
                  ${ha({valueText:m.winRate!==null?`${m.winRate}%`:"-",ratio:m.winRate??0,label:_("card.stats_wins_label","wins"),sublabel:$,toneClass:I,accentValue:!0})}
                  ${ha({valueText:m.pointsFor!==null?String(m.pointsFor):"-",ratio:m.scoredRatio,label:_("card.stats_points_scored","points scored"),sublabel:T,toneClass:"stat-gauge-accent",accentValue:!0})}
                  ${ha({valueText:m.pointsAgainst!==null?String(m.pointsAgainst):"-",ratio:m.concededRatio,label:_("card.stats_points_conceded","points conceded"),sublabel:R,toneClass:f?"stat-gauge-neutral":"stat-gauge-accent"})}
                </div>
                ${O?r`
                      <div class="stats-details-row ${j?"stats-details-aligned":""}">
                        ${G?r`
                              <div class="stat-detail-chip stat-detail-homeaway">
                                <span class="stat-detail-label">${_("card.stats_home_away","Home / Away")}${q}</span>
                                <span class="stat-detail-value">${Q}<span class="stat-detail-sep">/</span>${H}</span>
                              </div>
                            `:d}
                        ${m.pointsDiff!==null?r`
                              <div class="stat-detail-chip stat-detail-diff">
                                <span class="stat-detail-label">${_("card.stats_points_diff","Points diff")}${q}</span>
                                <span class="stat-detail-value ${m.pointsDiff>0?"diff-pos":m.pointsDiff<0?"diff-neg":""}">
                                  ${m.pointsDiff>0?`+${m.pointsDiff}`:String(m.pointsDiff)}
                                </span>
                              </div>
                            `:d}
                      </div>
                    `:d}
              `:r`<div class="stats-empty-text">${_("card.no_stats","No statistics available yet.")}</div>`}
        </div>
      </div>
    </ha-card>
  `}var Io=te`
  .stats-card {
    display: block;
    overflow: hidden;
    container-type: inline-size;
  }
  .stats-card.stats-spaced {
    margin-top: 12px;
  }
  .stats-card-header {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 14px 16px 4px;
    font-weight: 700;
    font-size: 1.05em;
    color: var(--primary-text-color);
  }
  .stats-card-header ha-icon {
    color: var(--ffbb-accent-color, #ff6b00);
    --mdc-icon-size: 20px;
  }
  .stats-card:not(.stats-compact) .stats-card-header {
    padding: 16px 16px 0 16px;
    font-size: 1.7em;
    font-weight: 600;
  }
  .stats-card:not(.stats-compact) .stats-card-header ha-icon {
    --mdc-icon-size: 28px;
  }
  .stats-card-subtitle {
    padding: 0 16px 6px;
    font-size: 0.82em;
    color: var(--secondary-text-color);
  }
  .stats-card-body {
    padding: 10px 16px 16px;
  }
  .stats-card-surface {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }
  .stats-rings-grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 12px;
    align-items: start;
  }
  .stat-gauge {
    display: flex;
    flex-direction: column;
    align-items: center;
    text-align: center;
    min-width: 0;
  }
  .stat-gauge-win-pos {
    --ring-color: var(--success-color, #43a047);
    --ring-bg: rgba(67, 160, 71, 0.1);
    --ring-track: rgba(67, 160, 71, 0.22);
  }
  .stat-gauge-win-neg {
    --ring-color: var(--error-color, #e53935);
    --ring-bg: rgba(229, 57, 53, 0.1);
    --ring-track: rgba(229, 57, 53, 0.22);
  }
  .stat-gauge-accent {
    --ring-color: var(--ffbb-accent-color, #ff6b00);
    --ring-bg: rgba(255, 107, 0, 0.1);
    --ring-track: rgba(255, 107, 0, 0.22);
  }
  .stat-gauge-neutral {
    --ring-color: var(--secondary-text-color, #9e9e9e);
    --ring-bg: rgba(158, 158, 158, 0.08);
    --ring-track: rgba(158, 158, 158, 0.22);
  }
  .stat-ring-wrap {
    position: relative;
    width: 80px;
    height: 80px;
    border-radius: 50%;
    display: flex;
    align-items: center;
    justify-content: center;
    background: var(--ring-bg, rgba(255, 107, 0, 0.1));
    background: color-mix(in srgb, var(--ring-color, #ff6b00) 10%, transparent);
  }
  .stat-ring-svg {
    width: 100%;
    height: 100%;
    transform: rotate(-90deg);
  }
  .stat-ring-track {
    fill: none;
    stroke: var(--ring-track, rgba(255, 107, 0, 0.22));
    stroke: color-mix(in srgb, var(--ring-color, #ff6b00) 22%, transparent);
    stroke-width: 7.5;
  }
  .stat-ring-fill {
    fill: none;
    stroke: var(--ring-color, #ff6b00);
    stroke-width: 7.5;
    stroke-linecap: round;
    transition: stroke-dashoffset 0.35s ease, opacity 0.2s ease;
  }
  .stat-ring-fill.is-empty {
    opacity: 0;
  }
  .stat-ring-value {
    position: absolute;
    inset: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 1.16em;
    font-weight: 800;
    color: var(--primary-text-color);
  }
  .stat-ring-value.stat-value-accent {
    color: var(--ring-color, #ff6b00);
  }
  .stat-gauge-label {
    margin-top: 7px;
    font-size: 0.84em;
    font-weight: 600;
    color: var(--secondary-text-color);
    line-height: 1.25;
  }
  .stat-gauge-sublabel {
    font-size: 0.8em;
    font-weight: 500;
    color: var(--secondary-text-color);
    opacity: 0.9;
    line-height: 1.25;
  }
  .stats-details-row {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 8px 10px;
    padding-top: 10px;
    border-top: 1px solid var(--divider-color, rgba(127, 127, 127, 0.2));
  }
  .stats-details-row.stats-details-aligned {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 12px;
    align-items: center;
  }
  .stats-details-aligned .stat-detail-homeaway {
    grid-column: 1;
    justify-self: safe center;
    white-space: nowrap;
  }
  .stats-details-aligned .stat-detail-diff {
    grid-column: 2 / span 2;
    justify-self: center;
    white-space: nowrap;
  }
  @container (max-width: 400px) {
    .stats-details-row.stats-details-aligned {
      display: flex;
      flex-wrap: wrap;
      justify-content: center;
    }
  }
  .stat-detail-chip {
    display: inline-flex;
    align-items: baseline;
    gap: 6px;
    font-size: 0.95em;
    padding: 5px 12px;
    border-radius: 999px;
    background: var(--secondary-background-color, rgba(127, 127, 127, 0.08));
    border: 1px solid var(--divider-color, rgba(127, 127, 127, 0.16));
  }
  .stat-detail-label {
    font-weight: 400;
    color: var(--secondary-text-color);
  }
  .stat-detail-value {
    font-weight: 700;
    color: var(--primary-text-color);
  }
  .stat-detail-sep {
    font-weight: 400;
    color: var(--secondary-text-color);
    opacity: 0.55;
    margin: 0 6px;
  }
  .stat-detail-value.diff-pos {
    color: var(--success-color, #43a047);
  }
  .stat-detail-value.diff-neg {
    color: var(--error-color, #e53935);
  }
  .stats-empty-text {
    text-align: center;
    padding: 14px 8px;
    color: var(--secondary-text-color);
    font-style: italic;
  }
  @media (max-width: 400px) {
    .stats-rings-grid {
      gap: 6px;
    }
    .stat-ring-wrap {
      width: 68px;
      height: 68px;
    }
    .stat-ring-value {
      font-size: 1em;
    }
    .stat-gauge-label,
    .stat-gauge-sublabel {
      font-size: 0.76em;
    }
  }
`;var Te=[{id:"general",icon:"mdi:tune-variant",key:"editor.tab_general",fallback:"General"},{id:"appearance",icon:"mdi:palette-outline",key:"editor.tab_appearance",fallback:"Appearance & Logos"},{id:"ranking_links",icon:"mdi:trophy-outline",key:"editor.tab_ranking_links",fallback:"Cards & Links"}],Ss=["show_match_card","show_stats_card","show_standings_card"],Cs=["#ff6b00","#1e88e5","#1a237e","#e53935","#2e7d32","#7b1fa2","#ffb300","#37474f"],ua=class extends X{static get properties(){return{hass:{attribute:!1},_config:{state:!0},_translations:{state:!0},_activeTab:{state:!0}}}static get styles(){return te`
      :host {
        display: block;
      }
      .editor-root {
        display: flex;
        flex-direction: column;
        gap: 12px;
      }
      .editor-banner {
        display: flex;
        align-items: center;
        gap: 12px;
        padding: 12px 14px;
        border-radius: 12px;
        background: var(--secondary-background-color, rgba(127, 127, 127, 0.08));
        border: 1px solid var(--divider-color, rgba(127, 127, 127, 0.2));
        border-left: 4px solid var(--editor-accent, #ff6b00);
      }
      .editor-banner-empty {
        color: var(--secondary-text-color);
        font-size: 0.9em;
      }
      .editor-banner-empty ha-icon {
        color: var(--editor-accent, #ff6b00);
        --mdc-icon-size: 22px;
        flex-shrink: 0;
      }
      .editor-banner-warning {
        border-left-color: var(--warning-color, #ffa600);
        background: rgba(255, 166, 0, 0.08);
        flex-wrap: wrap;
      }
      .editor-banner-warning ha-icon.banner-warn-icon {
        color: var(--warning-color, #ffa600);
        --mdc-icon-size: 22px;
        flex-shrink: 0;
      }
      .banner-warn-body {
        flex: 1 1 200px;
        min-width: 0;
        display: flex;
        flex-direction: column;
        gap: 8px;
      }
      .banner-warn-text {
        font-size: 0.86em;
        line-height: 1.35;
        color: var(--primary-text-color);
        word-break: break-word;
      }
      .banner-fix-btn {
        align-self: flex-start;
        display: inline-flex;
        align-items: center;
        gap: 6px;
        padding: 5px 12px;
        border-radius: 999px;
        border: 1px solid var(--warning-color, #ffa600);
        background: var(--card-background-color, #fff);
        color: var(--primary-text-color);
        font-size: 0.82em;
        font-weight: 600;
        font-family: inherit;
        cursor: pointer;
        transition: background 0.15s ease, transform 0.1s ease;
      }
      .banner-fix-btn:hover {
        background: rgba(255, 166, 0, 0.16);
      }
      .banner-fix-btn ha-icon {
        --mdc-icon-size: 16px;
        color: var(--warning-color, #ffa600);
      }
      .banner-logo {
        width: 40px;
        height: 40px;
        border-radius: 50%;
        object-fit: contain;
        background: #ffffff;
        padding: 3px;
        box-sizing: border-box;
        flex-shrink: 0;
        box-shadow: 0 1px 3px rgba(0, 0, 0, 0.14);
      }
      .banner-info {
        flex: 1 1 auto;
        min-width: 0;
      }
      .banner-title-row {
        display: flex;
        align-items: center;
        gap: 6px;
        flex-wrap: wrap;
      }
      .banner-team-name {
        font-weight: 700;
        font-size: 0.96em;
        color: var(--primary-text-color);
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        max-width: 100%;
      }
      .banner-pill {
        font-size: 0.7em;
        font-weight: 600;
        padding: 2px 7px;
        border-radius: 999px;
        background: rgba(127, 127, 127, 0.16);
        color: var(--secondary-text-color);
        white-space: nowrap;
      }
      .banner-subtitle {
        font-size: 0.8em;
        color: var(--secondary-text-color);
        margin-top: 2px;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .banner-rank {
        flex-shrink: 0;
        font-weight: 800;
        font-size: 0.86em;
        padding: 4px 10px;
        border-radius: 999px;
        border: 1.5px solid var(--editor-accent, #ff6b00);
        color: var(--editor-accent, #ff6b00);
      }
      .editor-tabs {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 4px;
        padding: 4px;
        border-radius: 12px;
        background: var(--secondary-background-color, rgba(127, 127, 127, 0.1));
        border: 1px solid var(--divider-color, rgba(127, 127, 127, 0.16));
      }
      .editor-tab {
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 6px;
        padding: 8px 6px;
        border: none;
        border-radius: 9px;
        background: transparent;
        color: var(--secondary-text-color);
        font-family: inherit;
        font-size: 0.84em;
        font-weight: 600;
        cursor: pointer;
        transition: background 0.15s ease, color 0.15s ease, box-shadow 0.15s ease;
        min-width: 0;
      }
      .editor-tab:hover {
        color: var(--primary-text-color);
      }
      .editor-tab[aria-selected="true"] {
        background: var(--card-background-color, #ffffff);
        color: var(--primary-text-color);
        box-shadow: 0 1px 4px rgba(0, 0, 0, 0.12);
      }
      .editor-tab ha-icon {
        --mdc-icon-size: 18px;
        flex-shrink: 0;
      }
      .editor-tab[aria-selected="true"] ha-icon {
        color: var(--editor-accent, #ff6b00);
      }
      .editor-tab-label {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .editor-panel {
        display: flex;
        flex-direction: column;
        gap: 12px;
      }
      .editor-section {
        border: 1px solid var(--divider-color, rgba(127, 127, 127, 0.2));
        border-radius: 12px;
        padding: 14px;
        background: var(--card-background-color, transparent);
      }
      .editor-section-header {
        display: flex;
        align-items: center;
        gap: 8px;
        margin-bottom: 12px;
        font-weight: 700;
        font-size: 0.92em;
        color: var(--primary-text-color);
      }
      .editor-section-header ha-icon {
        --mdc-icon-size: 19px;
        color: var(--editor-accent, #ff6b00);
      }
      .section-team-logo {
        width: 22px;
        height: 22px;
        border-radius: 50%;
        object-fit: contain;
        background: #ffffff;
        padding: 2px;
        box-sizing: border-box;
        box-shadow: 0 1px 2px rgba(0, 0, 0, 0.16);
        flex-shrink: 0;
      }
      .editor-mode-hint {
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 9px 12px;
        border-radius: 10px;
        background: var(--secondary-background-color, rgba(127, 127, 127, 0.08));
        color: var(--secondary-text-color);
        font-size: 0.82em;
        line-height: 1.35;
      }
      .editor-mode-hint ha-icon {
        --mdc-icon-size: 18px;
        color: var(--editor-accent, #ff6b00);
        flex-shrink: 0;
      }
      .editor-sub-label {
        font-size: 0.84em;
        font-weight: 600;
        color: var(--secondary-text-color);
        margin: 12px 0 4px;
      }
      .editor-switch-list {
        display: flex;
        flex-direction: column;
        gap: 2px;
        margin-top: 6px;
      }
      .editor-switch-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        padding: 7px 6px;
        border-radius: 8px;
        cursor: pointer;
        min-height: 36px;
        box-sizing: border-box;
        transition: background 0.12s ease;
      }
      .editor-switch-row:not(.is-disabled):hover {
        background: var(--secondary-background-color, rgba(127, 127, 127, 0.06));
      }
      .editor-switch-row.is-disabled {
        opacity: 0.55;
        cursor: not-allowed;
      }
      .editor-switch-text {
        flex: 1 1 auto;
        min-width: 0;
        display: flex;
        flex-direction: column;
        gap: 2px;
      }
      .editor-switch-label {
        font-size: 0.92em;
        color: var(--primary-text-color);
        line-height: 1.3;
      }
      .editor-switch-helper {
        font-size: 0.78em;
        color: var(--secondary-text-color);
        line-height: 1.35;
      }
      .editor-sub-form {
        display: block;
        margin: 4px 0 6px;
      }
      .color-picker-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        flex-wrap: wrap;
        gap: 12px;
        margin-top: 12px;
        padding-top: 12px;
        border-top: 1px dashed var(--divider-color, rgba(127, 127, 127, 0.25));
      }
      .color-picker-control {
        display: inline-flex;
        align-items: center;
        gap: 8px;
        font-size: 0.84em;
        font-weight: 600;
        color: var(--primary-text-color);
        cursor: pointer;
      }
      .color-native-input {
        width: 34px;
        height: 34px;
        padding: 2px;
        border-radius: 8px;
        border: 1px solid var(--divider-color, rgba(127, 127, 127, 0.35));
        background: var(--card-background-color, #ffffff);
        cursor: pointer;
      }
      .color-presets-group {
        display: flex;
        align-items: center;
        gap: 8px;
        flex-wrap: wrap;
      }
      .color-presets-label {
        font-size: 0.78em;
        color: var(--secondary-text-color);
      }
      .color-swatches {
        display: flex;
        align-items: center;
        gap: 6px;
        flex-wrap: wrap;
      }
      .color-swatch {
        width: 24px;
        height: 24px;
        border-radius: 50%;
        border: 2px solid rgba(255, 255, 255, 0.75);
        box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.2);
        padding: 0;
        cursor: pointer;
        transition: transform 0.12s ease, box-shadow 0.12s ease;
      }
      .color-swatch:hover {
        transform: scale(1.12);
      }
      .color-swatch.active {
        box-shadow: 0 0 0 2px var(--primary-text-color);
        transform: scale(1.12);
      }
      .editor-tab:focus-visible,
      .banner-fix-btn:focus-visible,
      .color-swatch:focus-visible,
      .color-native-input:focus-visible {
        outline: 2px solid var(--editor-accent, #ff6b00);
        outline-offset: 2px;
      }
      .card-version {
        text-align: right;
        font-size: 0.75em;
        font-weight: 500;
        color: var(--secondary-text-color);
        margin-top: 4px;
        opacity: 0.6;
      }
      @media (max-width: 440px) {
        .editor-tab {
          flex-direction: column;
          gap: 3px;
          padding: 7px 4px;
          font-size: 0.76em;
        }
      }
      @media (prefers-reduced-motion: reduce) {
        .banner-fix-btn,
        .editor-tab,
        .color-swatch {
          transition: none;
        }
      }
    `}constructor(){super(),this.hass=void 0,this._config=void 0,this._translationsLang="fr",this._translations=Ee("fr"),this._activeTab="general"}setConfig(e){let t=bt(e);this._config={entity:"",...ge,...t}}willUpdate(e){if(super.willUpdate(e),e.has("hass")&&this.hass){let t=wt(this.hass);t!==this._translationsLang&&(this._translationsLang=t,this._translations=Ee(t))}}_t(e,t=""){return vt(this._translations,e,t)}_normalizeHex(e){let t=String(e??"").trim().toLowerCase();if(/^#[0-9a-f]{6}$/.test(t))return t;let o=t.match(/^#([0-9a-f])([0-9a-f])([0-9a-f])$/);return o?`#${o[1]}${o[1]}${o[2]}${o[2]}${o[3]}${o[3]}`:""}_customColorHelper(){let e=this._t("editor.custom_accent_color_helper","Example: #1e88e5 or #ff6b00"),t=String(this._config?.custom_accent_color??"").trim();return t&&!Qe(t)?`\u26A0 ${this._t("editor.custom_accent_color_invalid","Not a valid color: the default orange is used.")} ${e}`:e}_entityHelper(){let e=this._t("editor.entity_helper","Select any sensor belonging to the team"),t=String(this._config?.entity??"").trim(),o=this.hass?.states;if(!t||!o||Object.keys(o).length===0||Object.prototype.hasOwnProperty.call(o,t))return e;let n=this._t("editor.entity_missing",'"{entity}" no longer exists (probably renamed): select it again.').replace("{entity}",()=>t),s=this._suggestEntity(t,o);if(!s)return`\u26A0 ${n}`;let i=this._t("editor.entity_suggestion","Suggestion: {entity}").replace("{entity}",()=>s);return`\u26A0 ${n} ${i}`}_suggestEntity(e,t){let o=Le(e,t,this.hass?.entities);return[o.poule,o.nextDate,...Object.values(o)].map(s=>s?.entity_id).find(s=>typeof s=="string"&&s.startsWith("sensor."))??""}_minimizeConfig(e){let t={};for(let[o,n]of Object.entries(e))if(o!=="display_mode"){if(o==="type"||o==="entity"){t[o]=n;continue}o in ge&&n===ge[o]||(t[o]=n)}return t}_emitConfig(e){let t=new CustomEvent("config-changed",{detail:{config:this._minimizeConfig(e)},bubbles:!0,composed:!0});this.dispatchEvent(t)}_applySuggestedEntity(e){!this._config||!e||this._emitConfig({...this._config,entity:e})}_setCustomColor(e){this._config&&this._emitConfig({...this._config,accent_color:"custom",custom_accent_color:e})}_schemaFieldNames(e){let t=new Set;for(let o of e||[])if(Array.isArray(o.schema))for(let n of this._schemaFieldNames(o.schema))t.add(n);else o.name&&t.add(o.name);return t}_valueChanged(e,t=null){if(!this._config||!this.hass||!e.detail||e.detail.value===void 0)return;let o=e.detail.value,n=["entity","custom_team_name","title","icon","custom_accent_color","stats_title","stats_icon","standings_title","standings_icon"],s,i=t?this._schemaFieldNames(t):null;if(i){s={...this._config};for(let l of i)l in o&&(s[l]=o[l]);for(let l of n)i.has(l)&&(!(l in o)||o[l]===void 0||o[l]===null)&&(s[l]="")}else{let l={...o};for(let u of n)(!(u in l)||l[u]===void 0||l[u]===null)&&(l[u]="");s={...this._config,...l}}let c=!i||i.has("logo_click_action");!this._config.disable_external_links&&s.disable_external_links?s.logo_click_action="none":c&&this._config.disable_external_links&&s.disable_external_links&&o.logo_click_action==="team_url"&&(s.disable_external_links=!1),this._emitConfig(s)}_onTabKeydown(e,t){let o=-1;if(e.key==="ArrowRight"?o=(t+1)%Te.length:e.key==="ArrowLeft"?o=(t-1+Te.length)%Te.length:e.key==="Home"?o=0:e.key==="End"&&(o=Te.length-1),o===-1)return;e.preventDefault();let n=Te[o];this._activeTab=n.id,this.updateComplete.then(()=>{this.shadowRoot?.querySelector(`[data-tab="${n.id}"]`)?.focus()})}_renderBanner(){let e=String(this._config?.entity??"").trim();if(!e)return r`
        <div class="editor-banner editor-banner-empty">
          <ha-icon icon="mdi:basketball"></ha-icon>
          <span>${this._t("editor.banner_empty","Select an FFBB team sensor below to get started.")}</span>
        </div>
      `;let t=this.hass?.states,o=!!(t&&Object.keys(t).length>0);if(o&&!Object.prototype.hasOwnProperty.call(t,e)){let _=this._t("editor.entity_missing",'"{entity}" no longer exists (probably renamed): select it again.').replace("{entity}",()=>e),m=this._suggestEntity(e,t);return r`
        <div class="editor-banner editor-banner-warning">
          <ha-icon class="banner-warn-icon" icon="mdi:alert-circle-outline"></ha-icon>
          <div class="banner-warn-body">
            <div class="banner-warn-text">${_}</div>
            ${m?r`
                  <button
                    type="button"
                    class="banner-fix-btn"
                    @click=${()=>this._applySuggestedEntity(m)}
                  >
                    <ha-icon icon="mdi:auto-fix"></ha-icon>
                    <span>${this._t("editor.banner_use_suggestion","Use {entity}").replace("{entity}",()=>m)}</span>
                  </button>
                `:d}
          </div>
        </div>
      `}let n=o?Le(e,t,this.hass?.entities):null,s=J(n?.poule?.attributes?.team)||(o?t[e]?.attributes?.friendly_name:"")||e,i=String(this._config?.custom_team_name??"").trim(),c=i||s,l=J(n?.poule?.attributes?.competition),u=J(n?.poule?.state),g=[l,u].filter(Boolean).join(" \u2022 ")||e,h=this._resolveTeamLogoUrl(n),f=Number(n?.rank?.state),p=Number.isFinite(f)&&f>0;return r`
      <div class="editor-banner editor-banner-team">
        <img
          class="banner-logo"
          src=${h}
          alt=""
          @error=${this._onLogoError}
        />
        <div class="banner-info">
          <div class="banner-title-row">
            <span class="banner-team-name">${c}</span>
            ${i?r`<span class="banner-pill">${this._t("editor.banner_custom_name_badge","Custom name")}</span>`:d}
          </div>
          <div class="banner-subtitle">${g}</div>
        </div>
        ${p?r`<span class="banner-rank">#${f}</span>`:d}
      </div>
    `}_resolveTeamLogoUrl(e){let t=e?.nextOpponent?.attributes?.team_logo_url||e?.lastOpponent?.attributes?.team_logo_url||e?.nextDate?.attributes?.team_logo_url||e?.lastDate?.attributes?.team_logo_url||Ae(e?.rank?.attributes?.standings,M(e?.poule?.attributes?.engagement_id))?.logo_url||null;return U(t)||A}_getEntitySectionLogo(){let e=String(this._config?.entity??"").trim(),t=this.hass?.states,o=!!(t&&Object.keys(t).length>0);if(!e||o&&!Object.prototype.hasOwnProperty.call(t,e))return null;let n=o?Le(e,t,this.hass?.entities):null;return this._resolveTeamLogoUrl(n)}_onLogoError(e){let t=e.target;t.src.endsWith(A)||(t.src=A)}_renderTabs(){return r`
      <div class="editor-tabs" role="tablist">
        ${Te.map((e,t)=>{let o=this._activeTab===e.id;return r`
            <button
              type="button"
              class="editor-tab"
              role="tab"
              data-tab=${e.id}
              aria-selected=${o?"true":"false"}
              tabindex=${o?"0":"-1"}
              @click=${()=>{this._activeTab=e.id}}
              @keydown=${n=>this._onTabKeydown(n,t)}
            >
              <ha-icon icon=${e.icon}></ha-icon>
              <span class="editor-tab-label">${this._t(e.key,e.fallback)}</span>
            </button>
          `})}
      </div>
    `}_renderForm(e,t){let o=this._config.disable_external_links&&this._config.logo_click_action==="team_url"?{...this._config,logo_click_action:"none"}:this._config;return r`
      <ha-form
        class="editor-form"
        data-form=${t}
        .hass=${this.hass}
        .data=${o}
        .schema=${e}
        .computeLabel=${n=>n.label||n.title}
        .computeHelper=${n=>n.helper}
        @value-changed=${n=>this._valueChanged(n,e)}
      ></ha-form>
    `}_renderModeHint(){return r`
      <div class="editor-mode-hint">
        <ha-icon icon="mdi:information-outline"></ha-icon>
        <span>${this._t("editor.match_hidden_hint","Match card is disabled: match-card-only options are hidden.")}</span>
      </div>
    `}_onSwitchChange(e,t){let o={...this._config,[e]:t};if(Ss.includes(e)&&!t){let n=re(o);if(!n.match&&!n.stats&&!n.standings){let s=this.shadowRoot?.querySelector(`ha-switch[data-config-key="${e}"]`);s&&(s.checked=!0);return}}e==="disable_external_links"&&!this._config.disable_external_links&&t&&(o.logo_click_action="none"),this._emitConfig(o)}_renderSwitchRow({key:e,label:t,helper:o="",disabled:n=!1}){return r`
      <label class="editor-switch-row ${n?"is-disabled":""}">
        <div class="editor-switch-text">
          <span class="editor-switch-label">${t}</span>
          ${o?r`<span class="editor-switch-helper">${o}</span>`:d}
        </div>
        <ha-switch
          data-config-key=${e}
          .checked=${!!this._config[e]}
          .disabled=${n}
          @change=${s=>this._onSwitchChange(e,!!s.target?.checked)}
        ></ha-switch>
      </label>
    `}_buildEntitySchema(){return[{name:"entity",label:this._t("editor.entity","FFBB team (sensor)"),helper:this._entityHelper(),selector:{entity:{filter:{integration:"ffbb_tracker",domain:"sensor"}}}}]}_buildMatchViewSchema(){return[{name:"match_card_layout",label:this._t("editor.match_card_layout","Match card layout"),default:"full",selector:{select:{mode:"dropdown",options:[{value:"full",label:this._t("editor.match_layout_full","Full (default)")},{value:"compact_symmetric",label:this._t("editor.match_layout_compact_symmetric","Compact \u2014 Face to face")},{value:"compact_aligned",label:this._t("editor.match_layout_compact_aligned","Compact \u2014 Stacked")}]}}},{name:"default_match_view",label:this._t("editor.default_match_view","Initial view"),default:"auto",selector:{select:{mode:"dropdown",options:[{value:"auto",label:this._t("editor.view_auto","Last match played until D+1")},{value:"next",label:this._t("editor.view_next","Always upcoming match")},{value:"last",label:this._t("editor.view_last","Last match (upcoming match at D-1)")}]}}}]}_buildMatchTitleSchema(){return[{name:"title",label:this._t("editor.title","Title"),helper:this._t("editor.title_helper",'Leave blank for a dynamic default title ("Next match" / "Live match" / "Last match"). If filled in, it is shown as a prefix in front of that dynamic title.'),selector:{text:{}}},{name:"icon",label:this._t("editor.icon","Icon"),selector:{icon:{}}}]}_buildColorSchema(){return[{name:"custom_team_name",label:this._t("editor.custom_team_name","Custom name for my team"),helper:this._t("editor.custom_team_name_helper","This card only. To change it everywhere, use the FFBB Tracker integration settings."),selector:{text:{}}},{name:"accent_color",label:this._t("editor.accent_color","Accent color"),default:"default",selector:{select:{mode:"dropdown",options:[{value:"default",label:this._t("editor.accent_color_default","Basketball orange (default)")},{value:"theme",label:this._t("editor.accent_color_theme","Home Assistant theme")},{value:"custom",label:this._t("editor.accent_color_custom","Custom color")}]}}},...this._config.accent_color==="custom"?[{name:"custom_accent_color",label:this._t("editor.custom_accent_color","Custom color code (HEX)"),helper:this._customColorHelper(),selector:{text:{}}}]:[]]}_buildLogoSizeSchema(){return[{name:"logo_size",label:this._t("editor.logo_size","Team logo size"),default:"medium",selector:{select:{mode:"dropdown",options:[{value:"small",label:this._t("editor.logo_size_small","Small")},{value:"medium",label:this._t("editor.logo_size_medium","Medium (default)")},{value:"large",label:this._t("editor.logo_size_large","Large")},{value:"extra_large",label:this._t("editor.logo_size_extra_large","Extra Large")}]}}}]}_buildRankingStyleSchema(){return[{name:"rank_badge_style",label:this._t("editor.rank_badge_style","Rank badge style"),default:"outline",selector:{select:{mode:"dropdown",options:[{value:"none",label:this._t("editor.rank_badge_none","Neutral (no podium)")},{value:"outline",label:this._t("editor.rank_badge_outline","Outline (gold, silver, bronze) \u2014 (default)")},{value:"solid",label:this._t("editor.rank_badge_solid","Solid metallic (gold, silver, bronze)")}]}}}]}_buildStatsCardSchema(){return[{name:"stats_title",label:this._t("editor.stats_title","Datas card title"),helper:this._t("editor.stats_title_helper","Leave blank for the default title"),selector:{text:{}}},{name:"stats_icon",label:this._t("editor.stats_icon","Datas card icon"),selector:{icon:{}}}]}_buildStandingsCardSchema(){return[{name:"standings_title",label:this._t("editor.standings_title","Standings card title"),helper:this._t("editor.standings_title_helper","Leave blank for the default title"),selector:{text:{}}},{name:"standings_icon",label:this._t("editor.standings_icon","Standings card icon"),selector:{icon:{}}}]}_buildInteractionsSchema(){return[{name:"logo_click_action",label:this._t("editor.logo_click_action","Action on match logos click"),helper:this._t("editor.logo_click_action_helper","Choose what opens when clicking a team logo on the match card."),default:"team_url",selector:{select:{mode:"dropdown",options:[{value:"none",label:this._t("editor.logo_action_none","No action")},{value:"team_url",label:this._t("editor.logo_action_team_url","Official FFBB team page")},{value:"more-info",label:this._t("editor.logo_action_more_info","Detailed view (more-info)")}]}}}]}_renderColorPicker(){if(this._config.accent_color!=="custom")return d;let e=this._normalizeHex(this._config.custom_accent_color),t=e||"#ff6b00",o=this._t("editor.color_picker_label","Pick a color");return r`
      <div class="color-picker-row">
        <label class="color-picker-control">
          <input
            type="color"
            class="color-native-input"
            aria-label=${o}
            .value=${t}
            @input=${n=>this._setCustomColor(n.target.value)}
          />
          <span>${o}</span>
        </label>
        <div class="color-presets-group">
          <span class="color-presets-label">${this._t("editor.color_presets_label","Quick colors")}</span>
          <div class="color-swatches">
            ${Cs.map(n=>{let s=e===n;return r`
                <button
                  type="button"
                  class="color-swatch ${s?"active":""}"
                  style="background-color: ${n};"
                  title=${n}
                  aria-label=${n}
                  aria-pressed=${s?"true":"false"}
                  @click=${()=>this._setCustomColor(n)}
                ></button>
              `})}
          </div>
        </div>
      </div>
    `}_renderActivePanel(e){let t=Number(e.match)+Number(e.stats)+Number(e.standings),o=Ze(this._config),n=e.match&&(!o||!!this._config.compact_info_bar),s=e.match&&(!o||!!this._config.compact_info_bar);if(this._activeTab==="appearance")return r`
        <div class="editor-panel" role="tabpanel">
          ${e.match?d:this._renderModeHint()}
          <div class="editor-section" data-section="color">
            <div class="editor-section-header">
              <ha-icon icon="mdi:palette-outline"></ha-icon>
              <span>${this._t("editor.color_section","Identity & Colors")}</span>
            </div>
            ${this._renderForm(this._buildColorSchema(),"color")}
            ${this._renderColorPicker()}
            ${n&&this._config.show_form!==!1||e.stats?r`
                  <div class="editor-switch-list">
                    ${n&&this._config.show_form!==!1?this._renderSwitchRow({key:"colored_form",label:this._t("editor.colored_form","Colorize recent form")}):d}
                    ${e.stats?this._renderSwitchRow({key:"colored_stats",label:this._t("editor.colored_stats","Colorize gauges (Datas card)")}):d}
                  </div>
                `:d}
          </div>
          ${e.match||e.standings?r`
                <div class="editor-section" data-section="logo">
                  <div class="editor-section-header">
                    <ha-icon icon="mdi:shield-account"></ha-icon>
                    <span>${this._t("editor.logo_section","Logos")}</span>
                  </div>
                  ${e.match&&!o?this._renderForm(this._buildLogoSizeSchema(),"logo"):d}
                  <div class="editor-switch-list">
                    ${e.match?r`
                          ${this._renderSwitchRow({key:"show_watermark",label:this._t("editor.show_watermark","Transparent background logos")})}
                          ${this._renderSwitchRow({key:"show_calendar_logos",label:this._t("editor.show_calendar_logos","Team logos in the calendar rows")})}
                        `:d}
                    ${this._renderSwitchRow({key:"show_standings_logos",label:this._t("editor.show_standings_logos","Team logos in standings rows (popup and standings card)")})}
                  </div>
                </div>
              `:d}
        </div>
      `;if(this._activeTab==="ranking_links")return r`
        <div class="editor-panel" role="tabpanel">
          ${e.match?d:this._renderModeHint()}
          ${e.match?r`
                <div class="editor-section" data-section="ranking">
                  <div class="editor-section-header">
                    <ha-icon icon="mdi:format-list-numbered"></ha-icon>
                    <span>${this._t("editor.ranking_section","Ranking")}</span>
                  </div>
                  <div class="editor-switch-list">
                    ${this._renderSwitchRow({key:"show_rank",label:this._t("editor.show_rank","Show team ranking")})}
                    ${this._config.show_rank!==!1?r`
                          <div class="editor-sub-form">
                            ${this._renderForm(this._buildRankingStyleSchema(),"ranking")}
                          </div>
                          ${this._renderSwitchRow({key:"standings_popup_detailed",label:this._t("editor.standings_popup_detailed","Detailed standings in popup"),helper:this._t("editor.standings_popup_detailed_helper","Show the full table (same columns as the secondary standings card) instead of the simple one.")})}
                        `:d}
                  </div>
                </div>
              `:d}
          ${e.stats?r`
                <div class="editor-section" data-section="stats_card">
                  <div class="editor-section-header">
                    <ha-icon icon="mdi:chart-donut"></ha-icon>
                    <span>${this._t("editor.stats_card_section","Datas card")}</span>
                  </div>
                  ${this._renderForm(this._buildStatsCardSchema(),"stats_card")}
                  <div class="editor-switch-list">
                    ${this._renderSwitchRow({key:"show_stats_details",label:this._t("editor.show_stats_details","Show averages, point diff and home/away record")})}
                  </div>
                </div>
              `:d}
          ${e.standings?r`
                <div class="editor-section" data-section="standings_card">
                  <div class="editor-section-header">
                    <ha-icon icon="mdi:card-multiple-outline"></ha-icon>
                    <span>${this._t("editor.standings_card_section","Standings card")}</span>
                  </div>
                  ${this._renderForm(this._buildStandingsCardSchema(),"standings_card")}
                  <div class="editor-switch-list">
                    ${this._renderSwitchRow({key:"show_standings_logos",label:this._t("editor.show_standings_logos","Team logos in standings rows (popup and standings card)")})}
                  </div>
                </div>
              `:d}
          ${e.match?r`
                <div class="editor-section" data-section="interactions">
                  <div class="editor-section-header">
                    <ha-icon icon="mdi:gesture-tap-button"></ha-icon>
                    <span>${this._t("editor.interactions_section","Interactions & Links")}</span>
                  </div>
                  ${this._renderForm(this._buildInteractionsSchema(),"interactions")}
                  <div class="editor-switch-list">
                    ${this._renderSwitchRow({key:"disable_external_links",label:this._t("editor.disable_external_links","Disable external links"),helper:this._t("editor.disable_external_links_helper","Prevents opening external tabs (Google Maps, Google Calendar, FFBB pages). Internal popups stay active.")})}
                  </div>
                </div>
              `:d}
        </div>
      `;let i=this._getEntitySectionLogo();return r`
      <div class="editor-panel" role="tabpanel">
        <div class="editor-section" data-section="entity">
          <div class="editor-section-header">
            ${i?r`
                  <img
                    class="section-team-logo"
                    src=${i}
                    alt=""
                    @error=${this._onLogoError}
                  />
                `:r`<ha-icon icon="mdi:basketball"></ha-icon>`}
            <span>${this._t("editor.team_section","FFBB Team")}</span>
          </div>
          ${this._renderForm(this._buildEntitySchema(),"entity")}
          <div class="editor-sub-label">${this._t("editor.display_mode","Cards to display")}</div>
          <div class="editor-switch-list">
            ${this._renderSwitchRow({key:"show_match_card",label:this._t("editor.show_match_card","Match card"),disabled:e.match&&t===1})}
            ${this._renderSwitchRow({key:"show_stats_card",label:this._t("editor.show_stats_card","Datas card (team stats)"),disabled:e.stats&&t===1})}
            ${this._renderSwitchRow({key:"show_standings_card",label:this._t("editor.show_standings_card","Standings card"),disabled:e.standings&&t===1})}
          </div>
        </div>
        ${e.match?r`
              <div class="editor-section" data-section="match_card">
                <div class="editor-section-header">
                  <ha-icon icon="mdi:basketball"></ha-icon>
                  <span>${this._t("editor.match_card_section","Match card")}</span>
                </div>
                ${this._renderForm(this._buildMatchViewSchema(),"match_view")}
                <div class="editor-switch-list">
                  ${o?this._renderSwitchRow({key:"compact_info_bar",label:this._t("editor.compact_info_bar","Show info bar (rank, form, venue)")}):r`
                        ${this._renderSwitchRow({key:"show_title",label:this._t("editor.show_title","Show title")})}
                        ${this._config.show_title!==!1?r`
                              <div class="editor-sub-form">
                                ${this._renderForm(this._buildMatchTitleSchema(),"match_title")}
                              </div>
                            `:d}
                        ${this._renderSwitchRow({key:"show_header",label:this._t("editor.show_header","Show header / Round")})}
                      `}
                  ${n?this._renderSwitchRow({key:"show_form",label:this._t("editor.show_form","Show recent form")}):d}
                  ${s?this._renderSwitchRow({key:"show_venue",label:this._t("editor.show_venue","Show venue")}):d}
                </div>
              </div>
            `:this._renderModeHint()}
      </div>
    `}render(){if(!this.hass||!this._config)return r``;let e=re(this._config),t=ia(this._config);return r`
      <div class="editor-root" style="--editor-accent: ${t};">
        ${this._renderBanner()}
        ${this._renderTabs()}
        ${this._renderActivePanel(e)}
        <div class="card-version">FFBB Tracker Card v${We}</div>
      </div>
    `}};customElements.get("ffbb-tracker-card-editor")||customElements.define("ffbb-tracker-card-editor",ua);var ga=class extends X{static get properties(){return{hass:{attribute:!1},_config:{state:!0},_activeModal:{state:!0},_manualView:{state:!0},_matchIndex:{state:!0}}}constructor(){super(),this.hass=void 0,this.preview=void 0,this._config=void 0,this._warnedAccentColor=null,this._translationsLang="en",this._translations=Ee("en"),this._activeModal=null,this._manualView=null,this._matchIndex=null,this._modalTrigger=null}static async getConfigElement(){return document.createElement("ffbb-tracker-card-editor")}static getStubConfig(e){return{entity:fo(e),...ge}}getCardSize(){let e=this._config?this._resolveEntities():null;return xo({config:this._config,standings:e?.rank?.attributes?.standings})}getGridOptions(){let e=re(this._config);return e.match&&!e.stats&&!e.standings&&Ze(this._config)?{columns:12,min_columns:6,min_rows:1}:{columns:12,min_columns:9,min_rows:3}}setConfig(e){if(!e||!e.entity)throw new Error("Please define an entity from the FFBB Tracker integration.");let t=bt(e),o={...ge,...t},n=this._config;n&&((n.entity!==o.entity||n.default_match_view!==o.default_match_view)&&(this._matchIndex=null,this._manualView=null),(n.entity!==o.entity||!re(o).match)&&(this._activeModal=null)),this._config=o,this._warnIfInvalidAccentColor()}_warnIfInvalidAccentColor(){let{accent_color:e,custom_accent_color:t}=this._config,o=String(t??"").trim();e!=="custom"||!o||Qe(o)||this._warnedAccentColor!==o&&(this._warnedAccentColor=o,console.warn(`[FFBB Tracker Card] custom_accent_color "${o}" is not a valid CSS color (use e.g. #1e88e5 or "blue"): the default orange is used.`))}willUpdate(e){if(super.willUpdate(e),e.has("hass")&&this.hass){let t=wt(this.hass);t!==this._translationsLang&&(this._translationsLang=t,this._translations=Ee(t))}}_t(e,t=""){return vt(this._translations,e,t)}_colon(){return this._translationsLang==="fr"?"\xA0:":":"}_getRankClass(e){if(!e||this._config?.rank_badge_style==="none")return"";let o=String(e).trim().match(/^(\d+)/);if(!o)return"";let n=parseInt(o[1],10);return n===1?"rank-gold":n===2?"rank-silver":n===3?"rank-bronze":""}_resolveEntities(){return Le(this._config.entity,this.hass?.states,this.hass?.entities)}_localeInfo(){let e=this.hass?.locale?.language||this.hass?.language||"en-US";return{language:e,hour12:yo(this.hass?.locale?.time_format,e)}}_formatDate(e){let{language:t,hour12:o}=this._localeInfo();return ra(e,t,{hour12:o,timeZone:ea(this.hass)})}_openMaps(e,t,o=""){if(this._config?.disable_external_links)return;let n=encodeURIComponent(o?.trim()||`${e} ${t}`.trim());window.open(`https://www.google.com/maps/search/?api=1&query=${n}`,"_blank","noreferrer")}_openCalendar(e,t,o,n,s,i=""){if(this._config?.disable_external_links||!e||e==="unknown"||e==="unavailable")return;let c=new Date(e);if(isNaN(c.getTime()))return;let l=new Date(c.getTime()+7200*1e3),u=_=>_.toISOString().replace(/[-:]|\.\d{3}/g,""),g=`${t} vs ${o}`,h=i?.trim()||`${n} ${s}`.trim(),f=this._t("card.calendar_details","FFBB match: {home} vs {away}").replace(/\{(home|away)\}/g,(_,m)=>m==="home"?t:o),p=`https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(g)}&dates=${u(c)}/${u(l)}&details=${encodeURIComponent(f)}&location=${encodeURIComponent(h)}`;window.open(p,"_blank","noreferrer")}_handleLogoClick(e,t,o){if(F(o)||o===this._t("card.exempt","Bye"))return;let n=this._config.logo_click_action||"team_url";if(n==="team_url"){if(this._config?.disable_external_links)return;t?window.open(t,"_blank","noreferrer"):(console.warn(`[FFBB Tracker Card] No URL found for team: "${o}".`),e&&this._fireMoreInfo(e))}else n==="more-info"&&e&&this._fireMoreInfo(e)}_fireMoreInfo(e){let t=new CustomEvent("hass-more-info",{bubbles:!0,composed:!0,detail:{entityId:e}});this.dispatchEvent(t)}_openModal(e){this._modalTrigger=this.shadowRoot?.activeElement??null,this._activeModal=e}_closeModal(){this._activeModal=null}updated(e){if(super.updated(e),!e.has("_activeModal"))return;let t=e.get("_activeModal");if(this._activeModal&&!t)this.shadowRoot?.querySelector(".modal-card")?.focus();else if(!this._activeModal&&t){let o=this._modalTrigger;this._modalTrigger=null,o&&o.isConnected&&typeof o.focus=="function"&&o.focus()}}_onModalKeydown(e){if(e.key==="Escape"){e.stopPropagation(),this._closeModal();return}if(e.key!=="Tab")return;let t=e.currentTarget.querySelector(".modal-card");if(!t)return;let o=[...t.querySelectorAll('[tabindex]:not([tabindex="-1"])')];if(o.length===0){e.preventDefault(),t.focus();return}let n=o[0],s=o[o.length-1],i=this.shadowRoot?.activeElement;e.shiftKey&&(i===n||i===t)?(e.preventDefault(),s.focus()):!e.shiftKey&&i===s&&(e.preventDefault(),n.focus())}_setManualView(e){this._manualView=e,this._matchIndex=null}_handleChevronClick(e,t){if(!(e==="prev"&&t.canGoPrev===!1||e==="next"&&t.canGoNext===!1))if(t.hasCalendar&&t.calendarMatches.length>1){let o=e==="prev"?t.chevronPrevIndex:t.chevronNextIndex;if(Number.isInteger(o)&&o>=0&&o<t.calendarMatches.length){this._matchIndex=o;let n=t.calendarMatches[o],s=!!(n.score||n.home_score!=null&&n.away_score!=null);this._manualView=n.is_played||s?"last":"next"}}else this._setManualView(e==="prev"?"last":"next")}_selectCalendarMatch(e,t){this._matchIndex=e,this._manualView=t?"last":"next",this._closeModal()}_onKeyActivate(e){return t=>{(t.key==="Enter"||t.key===" "||t.key==="Spacebar")&&(t.preventDefault(),e())}}_extractCalendarMatches(e){let t=this._config.entity?this.hass?.states[this._config.entity]:null;return Qt(e,t)}_renderScoreParts(e){let t=r`<span class="score-mine">${e.my}</span>`,o=r`<span class="score-theirs">${e.opponent}</span>`,n=r`<span class="score-sep"> - </span>`;return e.mineFirst===!1?r`${o}${n}${t}`:r`${t}${n}${o}`}_renderModal(e,t,o,n){if(!this._activeModal)return r``;if(this._activeModal==="standings"){let s=e.rank?.attributes?.standings||[],i=xt(s),c=J(e.poule?.attributes?.competition),l=J(e.poule?.state),u=(h,f)=>{let p=M(f);return!!p&&M(h?.engagement_id)===p},g=!!this._config?.standings_popup_detailed;return r`
        <div
          class="modal-backdrop"
          @click=${this._closeModal}
          @keydown=${this._onModalKeydown}
        >
          <div
            class="modal-card"
            role="dialog"
            aria-modal="true"
            aria-labelledby="ffbb-modal-title"
            tabindex="-1"
            @click=${h=>h.stopPropagation()}
          >
            <div class="modal-header">
              <div class="modal-title" id="ffbb-modal-title">
                <ha-icon icon="mdi:format-list-numbered"></ha-icon>
                <span>${this._t("card.standings_title","Standings")} ${l?`\u2022 ${l}`:""}</span>
              </div>
              <ha-icon
                class="modal-close-btn"
                icon="mdi:close"
                @click=${this._closeModal}
                @keydown=${this._onKeyActivate(this._closeModal)}
                role="button"
                tabindex="0"
                aria-label=${this._t("card.close","Close")}
              ></ha-icon>
            </div>
            ${c?r`<div class="modal-subtitle">${c}</div>`:""}
            <div class="modal-body" tabindex="0">
              ${i.length===0?r`
                    <div class="modal-empty-text">
                      ${this._t("card.no_standings","No standings data available.")}
                    </div>
                  `:g?da({rows:i,teamId:t,displayTeamName:n,t:(h,f)=>this._t(h,f),showLogos:this._config.show_standings_logos!==!1}):r`
                    <table class="standings-table">
                      <thead>
                        <tr>
                          <th>#</th>
                          <th class="col-team">${this._t("card.table_team","Team")}</th>
                          <th>${this._t("card.table_pts","Pts")}</th>
                          <th>${this._t("card.table_played","J")}</th>
                          <th>${this._t("card.table_wins","G")}</th>
                          <th>${this._t("card.table_losses","P")}</th>
                          <th>${this._t("card.table_draws","N")}</th>
                        </tr>
                      </thead>
                      <tbody>
                        ${i.map(h=>{let f=$t(h),p=!f&&u(h,t),_=p||!f&&u(h,o),m=p&&n?n:ca(h,(x,y)=>this._t(x,y));return r`
                            <tr class=${[_?"highlight-row":"",p?"my-team-row":""].filter(Boolean).join(" ")}>
                              <td class="pos-cell">${h.position||h.rank||"-"}</td>
                              <td class="col-team">${la(h.logo_url,this._config.show_standings_logos!==!1)}<span>${m}</span></td>
                              <td class="pts-cell">${h.points??h.pts??"-"}</td>
                              <td>${h.played??"-"}</td>
                              <td>${h.wins??h.won??"-"}</td>
                              <td>${h.losses??h.lost??"-"}</td>
                              <td>${h.draws??"0"}</td>
                            </tr>
                          `})}
                      </tbody>
                    </table>
                  `}
            </div>
          </div>
        </div>
      `}if(this._activeModal==="form"){let s=e.form?.state,i=s&&s!=="unknown"&&s!=="unavailable",c=i?s:"",l=this.hass?.config?.language||"",u={win:this._t("card.form_letter_win","W"),loss:this._t("card.form_letter_loss","L"),draw:this._t("card.form_letter_draw","D")},g=i?ft(e.form?.attributes?.current_streak||"",l,u):"",h=c.split("-").filter(Boolean);return r`
        <div
          class="modal-backdrop"
          @click=${this._closeModal}
          @keydown=${this._onModalKeydown}
        >
          <div
            class="modal-card"
            role="dialog"
            aria-modal="true"
            aria-labelledby="ffbb-modal-title"
            tabindex="-1"
            @click=${f=>f.stopPropagation()}
          >
            <div class="modal-header">
              <div class="modal-title" id="ffbb-modal-title">
                <ha-icon icon="mdi:chart-timeline-variant"></ha-icon>
                <span>${this._t("card.form_title","Recent form details")}</span>
              </div>
              <ha-icon
                class="modal-close-btn"
                icon="mdi:close"
                @click=${this._closeModal}
                @keydown=${this._onKeyActivate(this._closeModal)}
                role="button"
                tabindex="0"
                aria-label=${this._t("card.close","Close")}
              ></ha-icon>
            </div>
            <div class="modal-body form-modal-content" tabindex="0">
              ${h.length>0?r`
                    <div class="form-badges-container">
                      ${h.map(f=>{let p=Zt(f,l),_=`badge-${p}`,m=this._t(`card.${p}`,p),x=Ye(f,l,u);return r`
                          <div class="form-badge-pill ${_}">
                            <span class="pill-char">${x}</span>
                            <span class="pill-label">${m}</span>
                          </div>
                        `})}
                    </div>
                    ${g?r`
                          <div class="form-streak-box">
                            <span class="streak-label">${this._t("card.current_streak","Current streak")}${this._colon()}</span>
                            <strong class="streak-val">${g}</strong>
                          </div>
                        `:""}
                  `:r`
                    <div class="modal-empty-text">
                      ${this._t("card.no_form","No recent form data available.")}
                    </div>
                  `}
            </div>
          </div>
        </div>
      `}if(this._activeModal==="calendar"){let s=this._extractCalendarMatches(e),i=J(e.poule?.attributes?.competition),c=J(e.poule?.state),l=new Date,u=oa(e),g=na(s,l,u),h=e.nextOpponent?.attributes?.team_logo_url||e.lastOpponent?.attributes?.team_logo_url||e.nextDate?.attributes?.team_logo_url||A,f=e.rank?.attributes?.standings;return r`
        <div
          class="modal-backdrop"
          @click=${this._closeModal}
          @keydown=${this._onModalKeydown}
        >
          <div
            class="modal-card"
            role="dialog"
            aria-modal="true"
            aria-labelledby="ffbb-modal-title"
            tabindex="-1"
            @click=${p=>p.stopPropagation()}
          >
            <div class="modal-header">
              <div class="modal-title" id="ffbb-modal-title">
                <ha-icon icon="mdi:calendar-month-outline"></ha-icon>
                <span>${this._t("card.calendar_title","Season schedule")} ${c?`\u2022 ${c}`:""}</span>
              </div>
              <ha-icon
                class="modal-close-btn"
                icon="mdi:close"
                @click=${this._closeModal}
                @keydown=${this._onKeyActivate(this._closeModal)}
                role="button"
                tabindex="0"
                aria-label=${this._t("card.close","Close")}
              ></ha-icon>
            </div>
            ${i?r`<div class="modal-subtitle">${i}</div>`:""}
            <div class="modal-body" tabindex="0">
              ${s.length>0?r`
                    <div class="calendar-list">
                      ${s.map((p,_)=>{let m=p.home_team||"-",x=p.away_team||"-",y=!!p.is_exempt||F(p.home_team)||F(p.away_team),D=y?"":p.score||(p.home_score!=null&&p.away_score!=null?`${p.home_score} - ${p.away_score}`:""),N=this._formatDate(p.date||p.datetime),{isHomeMyTeam:S,isAwayMyTeam:C}=Je(p,t),E=S||C,$=!!(p.is_played||D),b=null;y&&(S!==C?b=S?"away":"home":b=F(m)?"home":"away");let T=this._t("card.exempt","Bye"),R=b==="home"?T:m,G=b==="away"?T:x,Q=_===g,H=!!p.is_stale&&!y&&!$,q=!H&&_t(p,l,u),j=b==="home"?A:yt({teamId:S?t:p.home_engagement_id,matchLogo:p.home_logo||p.home_team_logo,isMyTeam:S,myTeamLogo:h,nextOpponentId:e.nextOpponent?.attributes?.opponent_engagement_id,nextOpponentLogo:e.nextOpponent?.attributes?.opponent_logo_url,lastOpponentId:e.lastOpponent?.attributes?.opponent_engagement_id,lastOpponentLogo:e.lastOpponent?.attributes?.opponent_logo_url,standings:f}),O=b==="away"?A:yt({teamId:C?t:p.away_engagement_id,matchLogo:p.away_logo||p.away_team_logo,isMyTeam:C,myTeamLogo:h,nextOpponentId:e.nextOpponent?.attributes?.opponent_engagement_id,nextOpponentLogo:e.nextOpponent?.attributes?.opponent_logo_url,lastOpponentId:e.lastOpponent?.attributes?.opponent_engagement_id,lastOpponentLogo:e.lastOpponent?.attributes?.opponent_logo_url,standings:f}),I="";return y?I="":S?I="home":C&&(I="away"),r`
                          <div
                            class="calendar-row ${E?"highlight-row":""} ${Q?"next-match-row":""} ${y?"bye-row":""}"
                            @click=${()=>this._selectCalendarMatch(_,$)}
                            @keydown=${this._onKeyActivate(()=>this._selectCalendarMatch(_,$))}
                            role="button"
                            tabindex="0"
                            aria-label="${S&&n?n:R} vs ${C&&n?n:G}"
                          >
                            <div class="calendar-col-round">
                              <span class="cal-round-tag">${this._t("card.round_short","R")}${p.round||"-"}</span>
                              ${I?r`<span class="cal-venue-pill ${I==="home"?"pill-dom":"pill-ext"}">${I==="home"?this._t("card.home_short","HOME"):this._t("card.away_short","AWAY")}</span>`:""}
                            </div>
                            <div class="calendar-col-teams">
                              <div class="cal-team-line">
                                ${this._config.show_calendar_logos!==!1?r`
                                      <img
                                        class="cal-mini-logo"
                                        src=${j}
                                        alt=""
                                        @error=${k=>{let P=k.target;P.src.endsWith(A)||(P.src=A)}}
                                      />
                                    `:d}
                                <span class="cal-team ${S?"my-team-text":""} ${b==="home"?"bye-text":""}">${S&&n?n:R}</span>
                              </div>
                              <div class="cal-team-line">
                                ${this._config.show_calendar_logos!==!1?r`
                                      <img
                                        class="cal-mini-logo"
                                        src=${O}
                                        alt=""
                                        @error=${k=>{let P=k.target;P.src.endsWith(A)||(P.src=A)}}
                                      />
                                    `:d}
                                <span class="cal-team ${C?"my-team-text":""} ${b==="away"?"bye-text":""}">${C&&n?n:G}</span>
                              </div>
                            </div>
                            <div class="calendar-col-meta">
                              ${D?r`
                                    ${N?r`<div class="cal-date">${N.day}</div>`:d}
                                    <div class="cal-score">
                                      ${(()=>{let k=E?Xe(D,S):null;return k?this._renderScoreParts(k):D})()}
                                    </div>
                                  `:N?r`
                                    <div class="cal-date">${N.day}</div>
                                    ${H?r`<div class="cal-pending" title=${this._t("card.postponed","Postponed")}>${this._t("card.postponed","Postponed")}</div>`:q?r`<div class="cal-pending" title=${this._t("card.result_pending","Result pending")}>${this._t("card.result_pending_short","Pending")}</div>`:r`<div class="cal-time">${y?"-":N.time}</div>`}
                                  `:r`<div class="cal-date">-</div>`}
                            </div>
                          </div>
                        `})}
                    </div>
                  `:r`
                    <div class="modal-empty-text">
                      ${this._t("card.no_calendar","No schedule available.")}
                    </div>
                  `}
            </div>
          </div>
        </div>
      `}return r``}_computeViewModel(e){let{language:t,hour12:o}=this._localeInfo();return wo({entities:e,config:this._config,manualView:this._manualView,matchIndex:this._matchIndex,states:this.hass?.states,lang:this._translationsLang,locale:t,hour12:o,timeZone:ea(this.hass),t:(n,s)=>this._t(n,s),instanceLanguage:this.hass?.config?.language||"",isPreview:!!(this.preview||this.parentElement?.tagName==="HUI-CARD-PREVIEW"||this.closest&&this.closest("hui-card-preview"))})}render(){if(!this.hass||!this._config)return r``;let e=this._resolveEntities();if(!e)return r`
        <ha-card class="card-warning">
          ${this._t("card.not_configured","Card not configured")}
        </ha-card>
      `;let t=this._computeViewModel(e),{match:o,stats:n,standings:s}=t.visibleCards;if(!o&&!n&&!s)return r`
        <ha-card class="card-warning">
          ${this._t("card.no_card_selected","No card selected. Enable at least one card in the configuration.")}
        </ha-card>
      `;let i=Number(o)+Number(n)+Number(s);return r`
      ${o?t.isCompactMatch?r`
              <ha-card class="compact-match-card" style="--ffbb-accent-color: ${t.accentColor};">
                ${this._renderCompactMatchCard(t)}
              </ha-card>
              ${this._activeModal?r`
                    <div class="compact-modal-root" style="--ffbb-accent-color: ${t.accentColor};">
                      ${this._renderModal(e,t.teamId,t.opponentId,t.configuredTeamName)}
                    </div>
                  `:d}
            `:r`
              <ha-card style="--ffbb-accent-color: ${t.accentColor};">
                ${this._renderHeader(t)}

                <div class="container">
                  ${this._renderWatermark(t)}
                  ${this._renderMatchHeader(t)}
                  ${this._renderMatchArea(t)}
                  ${this._renderFooter(t)}
                </div>

                ${this._renderModal(e,t.teamId,t.opponentId,t.configuredTeamName)}
              </ha-card>
            `:d}

      ${n?Ro({standings:e.rank?.attributes?.standings,rankAttributes:e.rank?.attributes,calendarMatches:t.calendarMatches,poule:e.poule?.state,competition:e.poule?.attributes?.competition,teamId:t.teamId,accentColor:t.accentColor,title:t.statsTitle,icon:t.statsIcon,compact:i>1,spaced:o,showDetails:t.showStatsDetails,coloredStats:t.coloredStats,lang:this._translationsLang,t:(c,l)=>this._t(c,l)}):d}

      ${s?Lo({standings:e.rank?.attributes?.standings,poule:e.poule?.state,competition:e.poule?.attributes?.competition,teamId:t.teamId,displayTeamName:t.configuredTeamName,accentColor:t.accentColor,title:t.standingsTitle,icon:t.standingsIcon,compact:i>1,showLogos:this._config.show_standings_logos!==!1,t:(c,l)=>this._t(c,l)}):d}
    `}_renderHeader(e){let{showTitle:t,titleText:o,titleIcon:n}=e;return r`
      ${t&&(o||n)?r`
            <div class="card-header">
              ${n?r`<ha-icon .icon=${n}></ha-icon>`:""}
              ${o?r`<span class="card-header-title">${o}</span>`:""}
            </div>
          `:""}
    `}_renderWatermark(e){let{leftLogo:t,rightLogo:o}=e;return r`
      ${this._config.show_watermark?r`
            <img
              class="watermark watermark-left"
              src=${t}
              alt=""
              aria-hidden="true"
              @error=${n=>n.target.style.display="none"}
              @load=${n=>n.target.style.display=""}
            />
            <img
              class="watermark watermark-right"
              src=${o}
              alt=""
              aria-hidden="true"
              @error=${n=>n.target.style.display="none"}
              @load=${n=>n.target.style.display=""}
            />
          `:""}
    `}_renderMatchHeader(e){let{competition:t,pouleName:o,roundNumber:n}=e;return r`
      ${this._config.show_header?r`
            <div class="header">
              ${t||o?r`
                    <div class="header-main">
                      <span class="competition">${t}</span>
                      ${o?r`<span class="poule">${t?"\u2022 ":""}${o}</span>`:""}
                    </div>
                  `:""}
              <div
                class="header-round clickable-round"
                @click=${()=>this._openModal("calendar")}
                @keydown=${this._onKeyActivate(()=>this._openModal("calendar"))}
                role="button"
                tabindex="0"
                aria-label=${this._t("card.view_calendar","View full season schedule")}
                title=${this._t("card.view_calendar","View full season schedule")}
              >
                <span>${n?`${this._t("card.round","Round")} ${n}`:this._t("card.calendar_title","Schedule")}</span>
                <ha-icon icon="mdi:calendar-month-outline" class="round-cal-icon"></ha-icon>
              </div>
            </div>
          `:""}
    `}_renderMatchArea(e){let{isLive:t,canToggleView:o,isPostMatch:n,isGameDay:s,leftName:i,rightName:c,leftLogo:l,rightLogo:u,leftUrl:g,rightUrl:h,leftEntityId:f,rightEntityId:p,gymName:_,gymCity:m,gymAddress:x,dateFormatted:y,logoSizeClass:D,showRank:N,leftRank:S,rightRank:C,isCalendarClickable:E,isLogoClickable:$,hasStandingsData:b}=e,T=this._t("card.view_previous_match","Show previous match"),R=this._t("card.view_next_match","Show next match"),Q=this._config?.rank_badge_style==="solid"?"rank-solid":"",H=this._t("card.exempt","Bye"),q=e.isExempt&&!e.isHome||F(i)||i===H,j=e.isExempt&&e.isHome||F(c)||c===H,O=!!($&&!q),I=!!($&&!j);return r`
      <div class="match-area">
        <div class="team-logo-cell cell-left">
          <div
            class="logo-box ${D} ${O?"clickable":""}"
            @click=${()=>{O&&this._handleLogoClick(f,g,i)}}
            @keydown=${O?this._onKeyActivate(()=>this._handleLogoClick(f,g,i)):d}
            role=${O?"button":d}
            tabindex=${O?"0":d}
            aria-label=${O?this._t("card.view_team","View {team}").replace("{team}",i):d}
          >
            <img
              class="logo"
              src=${l}
              alt=""
              @error=${k=>{let P=k.target;P.src.endsWith(A)||(P.src=A)}}
            />
          </div>
        </div>

        <div class="center-meta-wrapper">
          ${o?r`
                <ha-icon
                  icon="mdi:chevron-left"
                  class="nav-chevron nav-chevron-left ${e.canGoPrev?"":"disabled"}"
                  @click=${()=>this._handleChevronClick("prev",e)}
                  @keydown=${this._onKeyActivate(()=>this._handleChevronClick("prev",e))}
                  role="button"
                  tabindex=${e.canGoPrev?"0":"-1"}
                  aria-disabled=${e.canGoPrev?d:"true"}
                  aria-label=${T}
                  title=${T}
                ></ha-icon>
              `:""}

          <div
            class="center-meta ${E?"clickable":""}"
            @click=${()=>{E&&this._openCalendar(e.targetDateStr,i,c,_,m,x)}}
            @keydown=${E?this._onKeyActivate(()=>this._openCalendar(e.targetDateStr,i,c,_,m,x)):d}
            role=${E?"button":d}
            tabindex=${E?"0":d}
            aria-label=${E?this._t("card.add_to_calendar","Add to Google Calendar"):d}
            title=${E?this._t("card.add_to_calendar","Add to Google Calendar"):""}
          >
            ${t?r`
                  <div class="badge badge-live">
                    <span class="live-dot"></span>
                    <span>${this._t("card.live","Live")}</span>
                  </div>
                  <div class="live-clock">
                    ${y?`${this._t("card.kickoff","Kick-off")} ${y.time}`:""}
                  </div>
                `:n?r`
                  ${y?r`<div class="match-day">${y.weekday} ${y.day}</div>`:""}
                  <div class="match-main">
                    <div class="score-display">
                      ${e.scoreParts?r`
                            <span class="sr-only">${`${this._t("card.your_score","Our score")}: ${e.scoreParts.my} \u2014 ${this._t("card.opponent_score","Opponent score")}: ${e.scoreParts.opponent}`}</span
                            ><span aria-hidden="true">${this._renderScoreParts(e.scoreParts)}</span
                            >
                          `:e.displayedScore}
                    </div>
                  </div>
                  ${e.displayedResult?r`<div class="badge badge-${e.displayedResult}">
                        ${this._t(`card.${e.displayedResult}`)}
                      </div>`:""}
                `:r`
                  ${y?r`
                        <div class="match-day">${y.weekday} ${y.day}</div>
                        <div class="match-main">
                          <div class="match-time">${e.isExempt?"-":y.time}</div>
                        </div>
                      `:r`<div class="match-main"><div class="match-time">-</div></div>`}
                  ${s&&!e.isStale&&!e.isExempt&&!e.isResultPending?r`<div class="badge badge-gameday">${this._t("card.gameday","Game day")}</div>`:""}
                  ${e.isExempt?r`<div class="badge badge-postponed">${this._t("card.exempt","Bye")}</div>`:""}
                  ${e.isResultPending&&!e.isExempt?r`<div class="badge badge-pending">${this._t("card.result_pending","Result pending")}</div>`:""}
                  ${e.isStale&&!e.isExempt?r`<div class="badge badge-postponed">${this._t("card.postponed","Postponed")}</div>`:""}
                `}
          </div>

          ${o?r`
                <ha-icon
                  icon="mdi:chevron-right"
                  class="nav-chevron nav-chevron-right ${e.canGoNext?"":"disabled"}"
                  @click=${()=>this._handleChevronClick("next",e)}
                  @keydown=${this._onKeyActivate(()=>this._handleChevronClick("next",e))}
                  role="button"
                  tabindex=${e.canGoNext?"0":"-1"}
                  aria-disabled=${e.canGoNext?d:"true"}
                  aria-label=${R}
                  title=${R}
                ></ha-icon>
              `:""}
        </div>

        <div class="team-logo-cell cell-right">
          <div
            class="logo-box ${D} ${I?"clickable":""}"
            @click=${()=>{I&&this._handleLogoClick(p,h,c)}}
            @keydown=${I?this._onKeyActivate(()=>this._handleLogoClick(p,h,c)):d}
            role=${I?"button":d}
            tabindex=${I?"0":d}
            aria-label=${I?this._t("card.view_team","View {team}").replace("{team}",c):d}
          >
            <img
              class="logo"
              src=${u}
              alt=""
              @error=${k=>{let P=k.target;P.src.endsWith(A)||(P.src=A)}}
            />
          </div>
        </div>

        <div class="team-name-cell name-left">
          <div class="team-title">${i}</div>
        </div>

        <div class="team-name-cell name-right">
          <div class="team-title">${c}</div>
        </div>

        ${N&&(S||C)?r`
              <div class="team-rank-cell rank-left">
                ${S?r`
                      <span
                        class="rank-badge ${this._getRankClass(S)} ${Q} ${b?"clickable-badge":""}"
                        @click=${()=>{b&&this._openModal("standings")}}
                        @keydown=${b?this._onKeyActivate(()=>this._openModal("standings")):d}
                        role=${b?"button":d}
                        tabindex=${b?"0":d}
                        aria-label=${b?this._t("card.view_standings","View league standings"):d}
                        title=${b?this._t("card.view_standings","View league standings"):""}
                      >${S}</span>
                    `:""}
              </div>
              <div class="team-rank-cell rank-right">
                ${C?r`
                      <span
                        class="rank-badge ${this._getRankClass(C)} ${Q} ${b?"clickable-badge":""}"
                        @click=${()=>{b&&this._openModal("standings")}}
                        @keydown=${b?this._onKeyActivate(()=>this._openModal("standings")):d}
                        role=${b?"button":d}
                        tabindex=${b?"0":d}
                        aria-label=${b?this._t("card.view_standings","View league standings"):d}
                        title=${b?this._t("card.view_standings","View league standings"):""}
                      >${C}</span>
                    `:""}
              </div>
            `:""}
      </div>
    `}_renderFooter(e){let{gymName:t,gymCity:o,gymAddress:n,hasValidForm:s,isPreview:i,displayFormTokens:c,displayFormStreak:l,showFormBlock:u,coloredForm:g,reserveVenueRow:h,isVenueClickable:f}=e;return r`
      ${u?r`
            <div
              class="footer-form clickable"
              @click=${()=>this._openModal("form")}
              @keydown=${this._onKeyActivate(()=>this._openModal("form"))}
              role="button"
              tabindex="0"
              aria-label=${this._t("card.view_form_details","View form details")}
              title=${this._t("card.view_form_details","View form details")}
            >
              <span class="form-sequence form-sequence-badges">${c.map(p=>r`<span class="form-badge-chip ${g?`form-char-${p.result}`:"form-char-plain"}">${p.label}</span>`)}</span>${l?r`<span class="form-streak-sep" aria-hidden="true">•</span><span class="form-streak">${l}</span>`:""}
              ${!s&&i?r`<span class="form-preview-tag">(${this._t("card.preview_example","example")})</span>`:""}
            </div>
          `:""}

      ${this._config.show_venue&&(t||o)?r`
            <div
              class="footer-venue ${f?"clickable":""}"
              @click=${()=>{f&&this._openMaps(t,o,n)}}
              @keydown=${f?this._onKeyActivate(()=>this._openMaps(t,o,n)):d}
              role=${f?"button":d}
              tabindex=${f?"0":d}
              aria-label=${f?this._t("card.open_maps","Open in Google Maps"):d}
              title=${f?this._t("card.open_maps","Open in Google Maps"):""}
            >
              <div class="venue-info">
                <ha-icon icon="mdi:map-marker-radius"></ha-icon>
                <span class="venue-text">${t?`${t}${o?` (${o})`:""}`:o}</span>
              </div>
            </div>
          `:this._config.show_venue&&h?r`
              <div class="footer-venue footer-venue-empty" aria-hidden="true">
                <div class="venue-info">
                  <ha-icon icon="mdi:map-marker-radius"></ha-icon>
                  <span class="venue-text">&nbsp;</span>
                </div>
              </div>
            `:""}
    `}_onLogoError(e){let t=e.target;t.src.endsWith(A)||(t.src=A)}_handleCompactMetaClick(e,t){t.stopPropagation(),e.hasCalendar?this._openModal("calendar"):e.isCalendarClickable&&this._openCalendar(e.targetDateStr,e.leftName,e.rightName,e.gymName,e.gymCity,e.gymAddress)}_renderCompactLogo({logo:e,name:t,entityId:o,url:n,clickable:s}){return r`
      <div
        class="compact-logo-box ${s?"clickable":""}"
        @click=${i=>{s&&(i.stopPropagation(),this._handleLogoClick(o,n,t))}}
        @keydown=${s?this._onKeyActivate(()=>this._handleLogoClick(o,n,t)):d}
        role=${s?"button":d}
        tabindex=${s?"0":d}
        aria-label=${s?this._t("card.view_team","View {team}").replace("{team}",t):d}
      >
        <img class="logo" src=${e} alt="" @error=${this._onLogoError} />
      </div>
    `}_compactUpcomingStatus(e){return e.isExempt?{label:this._t("card.exempt","Bye"),badgeCls:"badge-postponed"}:e.isStale?{label:this._t("card.postponed","Postponed"),badgeCls:"badge-postponed"}:e.isResultPending?{label:this._t("card.result_pending_short","Pending"),badgeCls:"badge-pending"}:e.isGameDay?{label:this._t("card.gameday","Game day"),badgeCls:"badge-gameday"}:{label:"",badgeCls:""}}_renderCompactCenter(e,t,o,n){let s=e.hasCalendar||e.isCalendarClickable,i=t?`${t} \xB7 `:"",c,l,u;if(e.isLive)c=r`<span class="compact-meta-top">${i}${o||"\xA0"}</span>`,l=r`<span class="compact-meta-main">${n}</span>`,u=r`<span class="badge badge-live compact-res-badge"><span class="live-dot"></span><span>${this._t("card.live","Live")}</span></span>`;else if(e.isPostMatch){let g=e.displayedResult?r`<span class="badge badge-${e.displayedResult} compact-res-badge">${this._t(`card.${e.displayedResult}`)}</span>`:r`<span class="compact-meta-bottom">${this._t("card.played_title","Played match")}</span>`;c=r`<span class="compact-meta-top">${i}${o||"\xA0"}</span>`,l=r`<span class="compact-meta-main">${e.scoreParts?this._renderScoreParts(e.scoreParts):e.displayedScore}</span>`,u=g}else{let g=this._compactUpcomingStatus(e),h=[t,o].filter(Boolean).join(" \xB7 ")||"\xA0";c=r`<span class="compact-meta-top compact-date-accent">${h}</span>`,l=r`<span class="compact-meta-main">${e.isExempt?"-":n}</span>`,u=g.label?r`<span class="badge ${g.badgeCls} compact-res-badge">${g.label}</span>`:d}return r`
      <div
        class="compact-center-meta ${s?"clickable":""}"
        @click=${g=>this._handleCompactMetaClick(e,g)}
        @keydown=${s?this._onKeyActivate(()=>this._handleCompactMetaClick(e,new Event("keydown"))):d}
        role=${s?"button":d}
        tabindex=${s?"0":d}
        aria-label=${s?this._t("card.view_calendar","View full season schedule"):d}
      >
        ${c}${l}${u}
      </div>
    `}_renderCompactAlignedRight(e,t,o,n){let s=e.hasCalendar||e.isCalendarClickable,i=t?`${t} \xB7 `:"";if(e.isPostMatch){let h=e.scoreParts?e.scoreParts.mineFirst===!1?e.scoreParts.opponent:e.scoreParts.my:"-",f=e.scoreParts?e.scoreParts.mineFirst===!1?e.scoreParts.my:e.scoreParts.opponent:"-";return r`
        <div
          class="compact-aligned-right ${s?"clickable":""}"
          @click=${p=>this._handleCompactMetaClick(e,p)}
          @keydown=${s?this._onKeyActivate(()=>this._handleCompactMetaClick(e,new Event("keydown"))):d}
          role=${s?"button":d}
          tabindex=${s?"0":d}
          aria-label=${s?this._t("card.view_calendar","View full season schedule"):d}
        >
          <div class="compact-aligned-meta is-post">
            <span class="compact-meta-top">${i}${o||"\xA0"}</span>
            ${e.displayedResult?r`<span class="badge badge-${e.displayedResult} compact-res-badge">${this._t(`card.${e.displayedResult}`)}</span>`:r`<span class="compact-meta-bottom">${this._t("card.played_title","Played match")}</span>`}
          </div>
          <div class="compact-aligned-scores">
            <span class="compact-score-num ${e.isHome?"score-mine":""}">${h}</span>
            <span class="compact-score-num ${e.isHome?"":"score-mine"}">${f}</span>
          </div>
        </div>
      `}let c=this._compactUpcomingStatus(e),l=r`<span class="compact-meta-top ${e.isLive?"":"compact-date-accent"}">${[t,o].filter(Boolean).join(" \xB7 ")||"\xA0"}</span>`,u=r`<span class="compact-meta-main">${e.isExempt&&!e.isLive?"-":n}</span>`,g=e.isLive?r`<span class="badge badge-live compact-res-badge"><span class="live-dot"></span><span>${this._t("card.live","Live")}</span></span>`:c.label?r`<span class="badge ${c.badgeCls} compact-res-badge">${c.label}</span>`:d;return r`
      <div
        class="compact-aligned-right ${s?"clickable":""}"
        @click=${h=>this._handleCompactMetaClick(e,h)}
        @keydown=${s?this._onKeyActivate(()=>this._handleCompactMetaClick(e,new Event("keydown"))):d}
        role=${s?"button":d}
        tabindex=${s?"0":d}
        aria-label=${s?this._t("card.view_calendar","View full season schedule"):d}
      >
        <div class="compact-aligned-meta">${l}${u}${g}</div>
      </div>
    `}_renderCompactRankBadge(e,t,o){return r`
      <span
        class="rank-badge ${this._getRankClass(e)} ${o?"rank-solid":""} ${t.hasStandingsData?"clickable-badge":""}"
        @click=${n=>{t.hasStandingsData&&(n.stopPropagation(),this._openModal("standings"))}}
        @keydown=${t.hasStandingsData?this._onKeyActivate(()=>this._openModal("standings")):d}
        role=${t.hasStandingsData?"button":d}
        tabindex=${t.hasStandingsData?"0":d}
        aria-label=${t.hasStandingsData?this._t("card.view_standings","View league standings"):d}
      >${e}</span>
    `}_renderCompactFooter(e){if(!e.showCompactFooter)return d;let t=e.showRank?e.leftRank:"",o=e.showRank?e.rightRank:"",n=!!e.showFormBlock,s=!!(this._config.show_venue&&(e.gymCity||e.gymName));if(!t&&!o&&!n&&!s)return d;let i=this._config?.rank_badge_style==="solid",c=e.gymCity||e.gymName;return r`
      <div class="compact-footer">
        <div class="compact-footer-left">
          ${t?this._renderCompactRankBadge(t,e,i):d}
          ${n?r`
                <div
                  class="compact-form-pill is-badges"
                  @click=${l=>{l.stopPropagation(),this._openModal("form")}}
                  @keydown=${this._onKeyActivate(()=>this._openModal("form"))}
                  role="button"
                  tabindex="0"
                  aria-label=${this._t("card.view_form_details","View form details")}
                >
                  ${e.displayFormTokens.map(l=>r`<span class="compact-form-chip ${e.coloredForm?`form-char-${l.result}`:"form-char-plain"}">${l.label}</span>`)}
                </div>
              `:d}
        </div>
        ${s?r`
              <div
                class="compact-venue ${e.isVenueClickable?"clickable":""}"
                @click=${l=>{e.isVenueClickable&&(l.stopPropagation(),this._openMaps(e.gymName,e.gymCity,e.gymAddress))}}
                @keydown=${e.isVenueClickable?this._onKeyActivate(()=>this._openMaps(e.gymName,e.gymCity,e.gymAddress)):d}
                role=${e.isVenueClickable?"button":d}
                tabindex=${e.isVenueClickable?"0":d}
                aria-label=${e.isVenueClickable?this._t("card.open_maps","Open in Google Maps"):d}
              >
                <ha-icon icon="mdi:map-marker-radius"></ha-icon>
                <span class="compact-venue-text">${c}</span>
              </div>
            `:r`<span></span>`}
        <div class="compact-footer-right">
          ${o?this._renderCompactRankBadge(o,e,i):d}
        </div>
      </div>
    `}_renderCompactMatchCard(e){let t=this._t("card.exempt","Bye"),o=e.isExempt&&!e.isHome||F(e.leftName)||e.leftName===t,n=e.isExempt&&e.isHome||F(e.rightName)||e.rightName===t,s=!!(e.isLogoClickable&&!o),i=!!(e.isLogoClickable&&!n),c=e.roundNumber?`${this._t("card.round_short","R")}${e.roundNumber}`:"",l=e.dateFormatted?.weekday?e.dateFormatted.weekday.charAt(0).toUpperCase()+e.dateFormatted.weekday.slice(1):"",u=e.dateFormatted?.day?e.dateFormatted.day.replace(/(\s+)([a-z\u00e0-\u00ff])/i,(x,y,D)=>y+D.toUpperCase()):"",g=e.dateFormatted?`${l} ${u}`:"",h=e.isExempt?"-":e.dateFormatted?.time||"-",f=this._t("card.view_previous_match","Show previous match"),p=this._t("card.view_next_match","Show next match"),_=e.canToggleView?r`
          <ha-icon
            icon="mdi:chevron-left"
            class="compact-chevron ${e.canGoPrev?"":"disabled"}"
            @click=${()=>this._handleChevronClick("prev",e)}
            @keydown=${this._onKeyActivate(()=>this._handleChevronClick("prev",e))}
            role="button"
            tabindex=${e.canGoPrev?"0":"-1"}
            aria-disabled=${e.canGoPrev?d:"true"}
            aria-label=${f}
            title=${f}
          ></ha-icon>
        `:d,m=e.canToggleView?r`
          <ha-icon
            icon="mdi:chevron-right"
            class="compact-chevron ${e.canGoNext?"":"disabled"}"
            @click=${()=>this._handleChevronClick("next",e)}
            @keydown=${this._onKeyActivate(()=>this._handleChevronClick("next",e))}
            role="button"
            tabindex=${e.canGoNext?"0":"-1"}
            aria-disabled=${e.canGoNext?d:"true"}
            aria-label=${p}
            title=${p}
          ></ha-icon>
        `:d;if(e.matchCardLayout==="compact_aligned"){let x="";return e.isLive?x="stripe-live":e.isPostMatch&&e.displayedResult==="win"?x="stripe-win":e.isPostMatch&&e.displayedResult==="loss"?x="stripe-loss":(e.isExempt||e.isStale)&&(x="stripe-muted"),r`
        <div class="compact-main compact-aligned">
          <span class="compact-status-stripe ${x}"></span>
          ${_}
          <div class="compact-aligned-teams">
            <div class="compact-aligned-row">
              ${this._renderCompactLogo({logo:e.leftLogo,name:e.leftName,entityId:e.leftEntityId,url:e.leftUrl,clickable:s})}
              <span class="compact-team-name">${e.leftName}</span>
            </div>
            <div class="compact-aligned-row">
              ${this._renderCompactLogo({logo:e.rightLogo,name:e.rightName,entityId:e.rightEntityId,url:e.rightUrl,clickable:i})}
              <span class="compact-team-name">${e.rightName}</span>
            </div>
          </div>
          ${this._renderCompactAlignedRight(e,c,g,h)}
          ${m}
        </div>
        ${this._renderCompactFooter(e)}
      `}return r`
      <div class="compact-main compact-symmetric">
        ${_}
        <div class="compact-vs-grid">
          <div class="compact-side">
            ${this._renderCompactLogo({logo:e.leftLogo,name:e.leftName,entityId:e.leftEntityId,url:e.leftUrl,clickable:s})}
            <span class="compact-team-name">${e.leftName}</span>
          </div>
          ${this._renderCompactCenter(e,c,g,h)}
          <div class="compact-side compact-side-right">
            <span class="compact-team-name">${e.rightName}</span>
            ${this._renderCompactLogo({logo:e.rightLogo,name:e.rightName,entityId:e.rightEntityId,url:e.rightUrl,clickable:i})}
          </div>
        </div>
        ${m}
      </div>
      ${this._renderCompactFooter(e)}
    `}static get styles(){return[So,Eo,Io]}};customElements.get("ffbb-tracker-card")||customElements.define("ffbb-tracker-card",ga);console.info(`%c FFBB Tracker Card %c v${We} `,"color: white; background: #e02424; font-weight: 700; border-radius: 3px 0 0 3px;","color: #e02424; background: white; font-weight: 700; border-radius: 0 3px 3px 0;");var et=window;et.customCards=et.customCards||[];var zo=et.customCards.findIndex(a=>a.type==="ffbb-tracker-card"),Po={type:"ffbb-tracker-card",name:`FFBB Tracker v${We}`,preview:!0,description:"Display French Basketball Federation match schedules, live scores, and gym venue."};zo!==-1?et.customCards[zo]=Po:et.customCards.push(Po);
