import {build} from 'vite'
import {readFile,writeFile,readdir} from 'node:fs/promises'
const {output}=await build({publicDir:false,
 build:{write:false,assetsInlineLimit:256000,cssCodeSplit:false,modulePreload:false,
    rollupOptions:{output:{inlineDynamicImports:true}}}
})
const style=output.find(o=>o.fileName.endsWith('.css')).source
const program=output.find(o=>o.type==='chunk'&&o.isEntry).code
const template=output.find(o=>o.fileName==='index.html').source
const data=async file=>(await readFile('public/'+file)).toString('base64')
const intro=await data('first-contact.mp3'),voice=await data('voice.mp3'),pdf=await data('Rudraksh-Kapoor.pdf')
const credits=await Promise.all((await readdir('licenses')).map(p=>readFile('licenses/'+p,'utf8')))
const blobScript="const resumeFile=URL.createObjectURL(new Blob([Uint8Array.from(atob('"+pdf+"'), c=>c.charCodeAt(0))],{type:'application/pdf'}));document.addEventListener('click',event=>{const link=event.target.closest('a[href$=\\\"Rudraksh-Kapoor.pdf\\\"]');if(link){event.preventDefault();const a=document.createElement('a');a.href=resumeFile;a.download='Rudraksh-Kapoor.pdf';a.click()}},true);"
const html=template
 .replace(/<link[^>]*rel="stylesheet"[^>]*>/,()=>'<style>'+style+'</style>')
 .replace(/<script[^>]*src=[^>]*><\/script>/,()=>'<script type="module">'+blobScript+program.replace(/<\/script/gi,'<\\/script')+'</script>')
 .replace('./first-contact.mp3',()=> 'data:audio/mpeg;base64,'+intro)
 .replace('./voice.mp3',()=> 'data:audio/mpeg;base64,'+voice)
 .replace('</body>',()=> '<!--\n'+credits.join('\n\n').replaceAll('--','—')+'\n-->\n</body>')
if(html.includes('./assets/')||!html.includes('data:audio/mpeg')||!html.includes('data:font/woff2'))throw Error('Missing embedded dependencies')
await writeFile('Rudraksh-Kapoor.html',html)
console.log('Wrote Rudraksh-Kapoor.html')
