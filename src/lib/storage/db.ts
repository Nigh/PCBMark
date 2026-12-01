import type { BoardProject } from '../annotations/types';
const DB='boardmark', STORE='projects';
export async function saveProject(project:BoardProject){const db=await openDb();return new Promise<void>((resolve,reject)=>{const tx=db.transaction(STORE,'readwrite');tx.objectStore(STORE).put(project,'current');tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error);});}
export async function loadProject():Promise<BoardProject|null>{const db=await openDb();return new Promise((resolve,reject)=>{const req=db.transaction(STORE).objectStore(STORE).get('current');req.onsuccess=()=>resolve(req.result??null);req.onerror=()=>reject(req.error);});}
function openDb(){return new Promise<IDBDatabase>((resolve,reject)=>{const req=indexedDB.open(DB,1);req.onupgradeneeded=()=>req.result.createObjectStore(STORE);req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});}
