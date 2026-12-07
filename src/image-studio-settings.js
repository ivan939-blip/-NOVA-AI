export const STUDIO_STYLES=Object.freeze({auto:'',photo:'Photorealistic photography, realistic materials and natural lighting.',gothic:'Gothic visual aesthetic, ornamental details and dramatic atmosphere.',cyberpunk:'Cyberpunk visual aesthetic, futuristic materials and neon lighting.',fantasy:'Epic fantasy illustration, atmospheric depth and rich textures.',anime:'Anime illustration, expressive line art and deliberate shading.',render3d:'High-quality cinematic 3D render, detailed materials and lighting.'});
export function studioStyle(value){return Object.hasOwn(STUDIO_STYLES,value)?STUDIO_STYLES[value]:'';}
export function studioDimensions(ratio,resolution='auto'){
 const r=['1:1','9:16','16:9'].includes(ratio)?ratio:'9:16';
 const edges=({hd:[720,1280],fhd:[1080,1920],qhd:[1440,2560]})[resolution]||[1080,1920];
 const [short,long]=edges;
 return r==='1:1'?[resolution==='auto'?1080:long,resolution==='auto'?1080:long]:r==='16:9'?[long,short]:[short,long];
}
