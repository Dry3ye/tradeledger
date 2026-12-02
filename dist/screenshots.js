const accepted = new Set(['image/png','image/jpeg','image/webp','image/gif'])
const bucket = 'images'
let opening
function database() {
  if (!opening) opening = new Promise((resolve,reject) => {
    const request = indexedDB.open('tradeledger.screenshots.v1',1)
    request.onupgradeneeded = () => request.result.createObjectStore(bucket)
    request.onsuccess = () => {
      const db = request.result
      db.onversionchange = () => {db.close();opening=null}
      resolve(db)
    }
    request.onerror = () => reject(request.error)
  }).catch(error=>{opening=null;throw error})
  return opening
}
async function writeImages(entries, remove = []) {
  if (!entries.length && !remove.length) return
  const db = await database()
  await new Promise((resolve,reject)=>{
    const tx=db.transaction(bucket,'readwrite'), store=tx.objectStore(bucket)
    tx.oncomplete=resolve
    tx.onabort=()=>reject(tx.error || new Error('Image storage write interrupted.'))
    entries.forEach(image=>store.add(image.file,image.id))
    remove.forEach(id=>store.delete(id))
  })
}
async function readImage(id) {
  const db=await database()
  return new Promise((resolve,reject)=>{
    const request=db.transaction(bucket).objectStore(bucket).get(id)
    request.onsuccess=()=>resolve(request.result)
    request.onerror=()=>reject(request.error)
  })
}
function node(tag,text,cls) {
  const n=document.createElement(tag)
  if(text!==undefined)n.textContent=text
  if(cls)n.className=cls
  return n
}
function button(text,action) {
  const b=node('button',text)
  b.type='button'
  b.onclick=action
  return b
}
export function mountScreenshots(form, references = [], readOnly = false) {
  const original=Array.isArray(references)?references:[]
  const items=original.map(r=>({...r}))
  const root=node('section',undefined,'shot-section')
  const gallery=node('div',undefined,'shot-gallery')
  const status=node('p','', 'shot-status')
  status.setAttribute('role','status')
  root.append(node('h3','Setup screenshots'),gallery)
  const picker=node('input')
  picker.type='file'
  picker.multiple=true
  picker.accept=Array.from(accepted).join(',')
  picker.setAttribute('aria-label','Attach setup screenshots')
  if(!readOnly)root.append(picker)
  root.append(status)
  form.querySelector('.actions').before(root)
  const urls=new Map()
  let disposed=false, pending=false, viewer=null
  function clearUrl(id) {
    if(urls.has(id))URL.revokeObjectURL(urls.get(id))
    urls.delete(id)
  }
  function preview(item,url) {
    viewer=node('dialog',undefined,'shot-viewer')
    const im=node('img')
    im.src=url;im.alt=item.name
    im.style.cssText='display:block;max-width:100%;max-height:76vh;object-fit:contain;margin:auto'
    viewer.style.width='min(1100px,95vw)'
    viewer.append(node('h3',item.name),im,button('Close image',()=>viewer.close()))
    const active=viewer
    viewer.onclose=()=>{active.remove();if(viewer===active)viewer=null}
    document.body.append(viewer)
    viewer.showModal()
  }
  async function tile(item) {
    const box=node('figure',undefined,'shot-tile')
    const open=button('Loading image…',()=>{})
    open.disabled=true
    const caption=node('figcaption',item.name)
    box.append(open,caption)
    if(!readOnly)box.append(button('Remove',()=>{
      const i=items.indexOf(item)
      if(i>=0)items.splice(i,1)
      clearUrl(item.id);box.remove()
      status.textContent='Save the trade to apply attachment changes.'
    }))
    gallery.append(box)
    try {
      const file=item.file || await readImage(item.id)
      if(disposed || !items.includes(item))return
      if(!file)throw Error()
      const url=URL.createObjectURL(file)
      urls.set(item.id,url)
      const im=node('img')
      im.alt='View '+item.name;im.src=url
      im.style.cssText='width:104px;height:70px;object-fit:cover;display:block'
      open.replaceChildren(im);open.disabled=false;open.onclick=()=>preview(item,url)
    } catch {open.textContent='Image unavailable on this device'}
  }
  items.forEach(tile)
  picker.onchange=async()=>{
    if(pending)return
    pending=true;picker.disabled=true
    const errors=[]
    try {
      for(const file of picker.files) {
        if(!accepted.has(file.type)||!file.size){errors.push(file.name+': choose a PNG, JPEG, WebP or GIF image.');continue}
        const url=URL.createObjectURL(file)
        try {
          const im=new Image();im.src=url;await im.decode()
        } catch {errors.push(file.name+': the file could not be read as an image.');continue}
        finally {URL.revokeObjectURL(url)}
        if(disposed)return
        const item={id:crypto.randomUUID(),name:file.name,file}
        items.push(item);await tile(item)
      }
      status.textContent=errors.join(' ') || 'Save the trade to keep the selected screenshots on this device.'
    } finally {pending=false;picker.disabled=false;picker.value=''}
  }
  return {
    async save(commit) {
      if(pending)throw new Error('Wait for the selected images to finish loading.')
      const additions=items.filter(i=>i.file)
      const refs=items.map(({id,name})=>({id,name}))
      try { await writeImages(additions) }
      catch {throw new Error('Screenshot storage is full or unavailable. Your entry remains open. Remove images or free device storage and retry.')}
      try {await commit(refs)}
      catch(error){await writeImages([],additions.map(i=>i.id)).catch(()=>{});throw error}
      await writeImages([],original.filter(r=>!refs.some(i=>i.id===r.id)).map(r=>r.id)).catch(()=>{})
    },
    dispose(){
      disposed=true
      if(viewer?.open)viewer.close()
      for(const id of urls.keys())clearUrl(id)
      root.remove()
    }
  }
}
