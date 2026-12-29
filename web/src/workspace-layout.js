import {useEffect,useState} from 'react';

const defaults={left:206,right:255,terminalHeight:0,leftOpen:true,rightOpen:true};
const bounds={left:[160,300],right:[220,360],terminalHeight:[0,2000]};
const clamp=(n,[min,max])=>Math.min(max,Math.max(min,n));
export const railWidth=42;
export function useWorkspaceLayout(){
  const [prefs,setPrefs]=useState(()=>{
    try{const p=JSON.parse(localStorage.getItem('specdesk-layout'))||{};return Object.fromEntries(Object.entries(defaults).map(([k,v])=>[k,typeof p[k]===typeof v?(bounds[k]?clamp(p[k],bounds[k]):p[k]):v]));}catch{return defaults;}
  });
  const viewport=()=>[document.documentElement.clientWidth,window.innerHeight];
  const [[width,height],setViewport]=useState(viewport);
  useEffect(()=>{const update=()=>setViewport(viewport());const observer=new ResizeObserver(update);observer.observe(document.documentElement);window.addEventListener('resize',update);return()=>{observer.disconnect();window.removeEventListener('resize',update);};},[]);
  useEffect(()=>{try{localStorage.setItem('specdesk-layout',JSON.stringify(prefs));}catch{/* preference is optional */}},[prefs]);
  const room=width-480-16;
  const [drawer,setDrawer]=useState(null);
  const leftMin=prefs.leftOpen?bounds.left[0]:railWidth;
  const rightMin=prefs.rightOpen?bounds.right[0]:railWidth;
  const compact=width<900 || room<leftMin+rightMin;
  const leftOpen=compact?drawer==='left':prefs.leftOpen;
  const rightOpen=compact?drawer==='right':prefs.rightOpen;
  const rightSize=prefs.rightOpen?Math.min(prefs.right,room-leftMin):railWidth;
  const leftSize=prefs.leftOpen?Math.min(prefs.left,room-rightSize):railWidth;
  const available=Math.max(0,height-64);
  const maxHeight=Math.max(0,available-Math.min(160,Math.floor(available/2)));
  const minHeight=Math.min(160,maxHeight);
  const terminalHeight=clamp(prefs.terminalHeight||Math.round(available/3),[minHeight,maxHeight]);
  function gutter(key){
    const horizontal=key==='terminalHeight';
    const size=horizontal?terminalHeight:key==='left'?leftSize:rightSize;
    const min=horizontal?minHeight:bounds[key][0];
    const max=horizontal?maxHeight:Math.max(min,Math.min(bounds[key][1],room-(key==='left'?rightSize:leftSize)));
    const update=n=>setPrefs(p=>({...p,[key]:clamp(n,[min,max])}));
    const increase=horizontal?'ArrowUp':key==='left'?'ArrowRight':'ArrowLeft';
    const decrease=horizontal?'ArrowDown':key==='left'?'ArrowLeft':'ArrowRight';
    const coordinate=e=>horizontal?e.clientY:e.clientX;
    return {role:'separator',tabIndex:0,'aria-orientation':horizontal?'horizontal':'vertical','aria-label':horizontal?'调整终端高度':key==='left'?'调整左栏宽度':'调整右栏宽度','aria-valuemin':min,'aria-valuemax':max,'aria-valuenow':size,
      onKeyDown:e=>{if(![increase,decrease,'Home','End'].includes(e.key))return;e.preventDefault();update(e.key==='Home'?min:e.key==='End'?max:size+(e.key===increase?16:-16));},
      onPointerDown:e=>{if(e.button!==0)return;e.preventDefault();e.currentTarget.focus();e.currentTarget.setPointerCapture(e.pointerId);e.currentTarget.dataset.start=String(coordinate(e));e.currentTarget.dataset.size=String(size);},
      onPointerMove:e=>{if(e.currentTarget.hasPointerCapture(e.pointerId))update(Number(e.currentTarget.dataset.size)+(coordinate(e)-Number(e.currentTarget.dataset.start))*(key==='left'?1:-1));}};
  }
  function setOpen(side,open){
    setDrawer(d=>open?side:d===side?null:d);
    if(!compact)setPrefs(p=>({...p,[`${side}Open`]:open}));
  }
  return {compact,leftOpen,rightOpen,leftSize,rightSize,terminalHeight,gutter,setOpen};
}
