"use client";
export const CONTEXT_EVENT = "mednotes-context";
export type ContextDetail = { kind: "sticker" } | { kind: "image"; el: HTMLElement } | { kind: "text"; x: number; y: number } | { kind: "none" };
export const emitContext = (detail: ContextDetail) => window.dispatchEvent(new CustomEvent<ContextDetail>(CONTEXT_EVENT, { detail }));
const TAP_MS = 400, TAP_MOVE = 9, HOVER_AWAY_MS = 300;
const CONTROLS = "button,input,select,textarea,label,a,.nb-layer-bar,[role=toolbar],[role=group],.ink-bar,.img-toolbar,.img-handle,.nb-sticker-handle,.dock,.sheet,.bubble";
const inside = (r: DOMRect, x: number, y: number, pad = 0) => r.width > 0 && x >= r.left-pad && x <= r.right+pad && y >= r.top-pad && y <= r.bottom+pad;
function onText(root: HTMLElement, x: number, y: number): boolean {
 const dom=root.querySelector(".ProseMirror"); if(!dom)return false;
 const walker=document.createTreeWalker(dom,NodeFilter.SHOW_TEXT), range=document.createRange();
 for(let node=walker.nextNode();node;node=walker.nextNode()){if(!node.textContent?.trim())continue;range.selectNodeContents(node);if(Array.from(range.getClientRects()).some(r=>inside(r,x,y,3)))return true;}
 return false;
}
export function watchContext(root: HTMLElement, api:{selected:()=>string|null;isEditing:()=>boolean;selectSticker:(uid:string)=>void;clear:()=>void}):()=>void {
 let start:{id:number;x:number;y:number;t:number;selected:string|null}|null=null,swallowUntil=0,hoverTimer=0;
 const stickerAt=(x:number,y:number):string|null=>{
  const list=Array.from(root.querySelectorAll<HTMLElement>(".nb-placed-sticker[data-uid]")).reverse();
  const hit=(behind:boolean)=>list.find(el=>(el.dataset.layer==="behind")===behind&&inside(el.getBoundingClientRect(),x,y));
  const front=hit(false);
  if(front&&!(front.dataset.solid!==undefined&&!api.isEditing()&&onText(root,x,y)))return front.dataset.uid??null;
  const back=hit(true); if(back&&(api.isEditing()||!onText(root,x,y)))return back.dataset.uid??null; return null;
 };
 const imageAt=(x:number,y:number):HTMLElement|null=>Array.from(root.querySelectorAll<HTMLElement>(".ProseMirror .img-box > img")).find(el=>inside(el.getBoundingClientRect(),x,y))??null;
 const release=()=>{window.clearTimeout(hoverTimer);hoverTimer=0;api.clear();};
 const selectedImage=()=>root.querySelector<HTMLElement>('.img-wrap[data-selected="true"]');
 const ownControl=(target:Element)=>!!target.closest(CONTROLS)||getComputedStyle(target).position==="fixed";
 const lineAt=(target:Element)=>target instanceof SVGElement&&!target.closest(".ProseMirror, .nb-placed-sticker");
 const onSelected=(x:number,y:number,pad=0)=>{
  const uid=api.selected(),sticker=uid?root.querySelector<HTMLElement>(`.nb-placed-sticker[data-uid="${uid}"]`):null;
  if(sticker&&inside(sticker.getBoundingClientRect(),x,y,pad))return true;
  const box=selectedImage();if(!box)return false;const bar=box.querySelector<HTMLElement>(".img-toolbar");
  return inside((box.querySelector(".img-box")??box).getBoundingClientRect(),x,y,pad)||!!bar&&inside(bar.getBoundingClientRect(),x,y,pad);
 };
 const hasSelection=()=>!!api.selected()||!!selectedImage();
 const down=(e:PointerEvent)=>{
  if(!e.isPrimary){start=null;return;}swallowUntil=0;start={id:e.pointerId,x:e.clientX,y:e.clientY,t:performance.now(),selected:api.selected()};
  if(e.pointerType==="pen"&&hasSelection()&&!ownControl(e.target as Element)&&!lineAt(e.target as Element)&&!onSelected(e.clientX,e.clientY,16)&&!stickerAt(e.clientX,e.clientY)&&!imageAt(e.clientX,e.clientY)){release();emitContext({kind:"none"});}
 };
 const hover=(e:PointerEvent)=>{
  if(e.pointerType!=="pen"||e.buttons!==0||!hasSelection())return;
  const overText=!!(e.target as HTMLElement).closest(".ProseMirror, canvas");
  if(!overText||onSelected(e.clientX,e.clientY,80)){window.clearTimeout(hoverTimer);hoverTimer=0;}
  else if(!hoverTimer)hoverTimer=window.setTimeout(()=>{release();emitContext({kind:"none"});},HOVER_AWAY_MS);
 };
 const leave=()=>{window.clearTimeout(hoverTimer);hoverTimer=0;};
 const up=(e:PointerEvent)=>{
  const s=start;start=null;if(!s||s.id!==e.pointerId)return;
  const x=e.clientX,y=e.clientY;if(performance.now()-s.t>TAP_MS||Math.hypot(x-s.x,y-s.y)>TAP_MOVE)return;
  if(ownControl(e.target as Element))return;
  if(lineAt(e.target as Element)){if(api.selected()!==s.selected)emitContext({kind:"sticker"});return;}
  const uid=stickerAt(x,y);if(uid){if(uid===s.selected)return;swallowUntil=performance.now()+500;emitContext({kind:"sticker"});api.selectSticker(uid);return;}
  if(onSelected(x,y))return;
  const img=imageAt(x,y);if(img){swallowUntil=performance.now()+500;api.clear();emitContext({kind:"image",el:img});return;}
  const text=onText(root,x,y);if(text&&e.pointerType==="pen"&&!hasSelection()&&!api.isEditing())return;
  release();emitContext(text?{kind:"text",x,y}:{kind:"none"});
 };
 const swallow=(e:Event)=>{if(performance.now()>swallowUntil)return;e.preventDefault();e.stopPropagation();};
 root.addEventListener("pointerdown",down,true);root.addEventListener("pointerup",up,true);root.addEventListener("pointermove",hover,true);root.addEventListener("pointerleave",leave);
 root.addEventListener("touchend",swallow,{capture:true,passive:false});root.addEventListener("mousedown",swallow,true);root.addEventListener("click",swallow,true);
 return()=>{leave();root.removeEventListener("pointerdown",down,true);root.removeEventListener("pointerup",up,true);root.removeEventListener("pointermove",hover,true);root.removeEventListener("pointerleave",leave);root.removeEventListener("touchend",swallow,true);root.removeEventListener("mousedown",swallow,true);root.removeEventListener("click",swallow,true);};
}
