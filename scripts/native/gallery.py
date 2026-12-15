"""Standalone comparison sheet built from actual Godot captures and the project's web QA stills."""
from pathlib import Path
from base64 import b64encode
from html import escape
from json import loads

root = Path(__file__).resolve().parents[2]
out = root/"native-build"
ref = root/"raw_data/精细化验收/shots"
sites = {"jiangjunshan":"将军山","jl_beidahu":"北大湖","jl_songhuahu":"松花湖"}


def figure(path, caption):
    src = b64encode(path.read_bytes()).decode()
    label = escape(caption)
    return f'<figure><img src="data:image/jpeg;base64,{src}" loading="lazy" alt="{label}"><figcaption>{label}</figcaption></figure>'


page = ["""<!doctype html><html lang="zh-CN"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>OpenSki · 原生画面对照</title>
<style>
*{box-sizing:border-box}body{margin:0 auto;padding:3vw;max-width:1680px;background:#0d1927;color:#e6f1fc;
font:16px/1.65 -apple-system,"PingFang SC",sans-serif}
nav{display:flex;gap:1.5em;position:sticky;top:0;background:#0d1927f2;padding:12px 0;z-index:2}
a,small{color:#84e3da;text-decoration:none}small{letter-spacing:.16em}
h1{margin:.4em 0;font-size:clamp(25px,4vw,48px)}h2{scroll-margin-top:80px;margin:1.8em 0 .8em}
p,figcaption{color:#bbcee2}section{display:grid;grid-template-columns:1fr 1fr;gap:20px}
figure{margin:0}img{display:block;width:100%;border-radius:12px;cursor:zoom-in}figcaption{padding:.5em 0}
dialog{border:0;padding:0;background:#0d1927;max-width:96vw}dialog::backdrop{background:#040a10eb}
dialog img{max-height:92vh;object-fit:contain;cursor:zoom-out} @media(max-width:760px){section{grid-template-columns:1fr}}
</style><small>OPEN SKI　 /　 METAL</small><h1>原生版画面对照</h1>
<p>Mac · Godot Mobile 渲染器实拍。每组首行是同一雪道进度附近的前后画面，跟拍距离已调整。角色特写使用测试机位。点图放大。</p>
<nav><a href="#jiangjunshan">将军山</a><a href="#jl_beidahu">北大湖</a><a href="#jl_songhuahu">松花湖</a><a href="#web">原版参考</a></nav>"""]
for site, title in sites.items():
    page.append(f'<h2 id="{site}">{title}</h2><section>')
    file = site+'-carve.jpg'
    page.append(figure(out/'before'/file, '首版 · 滑行'))
    page.append(figure(out/file, '本次 · 滑行'))
    for stage, label in [('front','正面 · 加速收身'),('profile','侧面 · 转弯')]:
        page.append(figure(out/f'{site}-{stage}.jpg',label))
    for stage, name, *_ in loads((out/f'bakes/{site}_views.json').read_text())['views']:
        page.append(figure(out/f'{site}-{stage}.jpg',name))
    page.append('</section>')
page.append('<h2 id="web">原版参考</h2><p>前期网页版验收存档。独立机位，供对照服装、材质和建筑风格。</p><section>')
for key, caption in [('ski-hero','双板 · 正面'),('ski-carve','双板 · 侧面'),('Bhall','B 区大厅'),('lodge','光明顶')]:
    path = ref/f'after-{key}.jpg'
    if path.exists():
        page.append(figure(path, caption))
page.append("""</section><dialog aria-label="点按关闭"><img alt="放大画面"></dialog>
<script>
const modal=document.querySelector('dialog');
for(const img of document.querySelectorAll('figure img'))img.onclick=()=>{
    modal.firstElementChild.src=img.src;modal.showModal()
};
modal.onclick=()=>modal.close();
</script></html>""")
(out/"原生画面对照.html").write_text('\n'.join(page))
