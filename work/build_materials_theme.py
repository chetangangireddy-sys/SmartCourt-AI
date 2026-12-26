from pathlib import Path
import json,shutil,html,textwrap
from reportlab.pdfgen import canvas
from reportlab.lib import colors
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import Paragraph
from reportlab.lib.styles import ParagraphStyle
pdfmetrics.registerFont(TTFont('Court','work/Inter.ttf'))
pdfmetrics.registerFont(TTFont('Court-Bold','work/Anton.ttf'))
pdfmetrics.registerFont(TTFont('MenloDeck','work/Menlo-Bold.ttf'))
out=Path('presentation-theme');out.mkdir(exist_ok=True);web=Path('site/.sites-checkout/public')
r=json.loads(Path('SmartCourt_v2/model/results.json').read_text())
slides=[
('SmartCourt','AI Assisted Tennis Coach','A training plan from your own tennis playstyle.','Start with the player, parent payer and the independent-practice problem.'),
('A court and a phone are a starting point','North Texas juniors with limited regular coaching','Published lesson prices cited in the submitted deck are $90–$125/hour. The proposed app price is $19.99/month. Actual willingness to pay still needs customer evidence.','Use the founder story briefly. Explain who pays and how the player practices today.'),
('Show an actual input and output','One stroke, then a practical next step','Use a recorded THETIS example or an eligible short video. Choose solo, partner or group practice. Export the report and show saved history.','Let the judge choose the practice constraint. Use downloaded evidence if startup is slow.'),
('265 of 360 strokes recognized','73.6% exact-stroke accuracy • macro F1 0.737','Original CNN: 239/360, 66.4%. Updated full model: 265/360, 73.6%. Slice serves improved from 2/30 to 14/30.','The full model combines temporal CNNs and video motion. The tablet model uses pose CNNs only and has a separate 67.5% result.'),
('Show where the model struggles','12 labels across 10 test players','Same participant split as the previous release. Earlier errors informed development. New phone footage needs an independent test. Angle error, speed, placement and shot-choice targets remain open.','Point to the confusion matrix. Explain a real failure before the judge asks.'),
('A local pilot resolves the business questions','Contact pool and customer evidence are different','Roughly 350 reachable contacts is an estimate. The deck scenario assumes 240 eligible players and 20% conversion. Record actual eligible offers, purchases and renewals.','Show the research form. State real counts only.'),
('Profit depends on price, usage and fees','Planning scenario, not measured sales','$19.99 price − $5.70 direct cost = $14.29 contribution. At $25 monthly fixed cost, two accounts cover modeled monthly operations. Initial $174 budget recovery is separate.','Use the calculator to show zero customers, lower conversion and higher processing costs.'),
('Support a measured local pilot','The next decision is repeat use and price acceptance','A defined customer, a working prototype and inspectable model outputs make the next test concrete. A small pilot should measure real phone performance, repeat use and purchases.','Invite questions. Keep roughly four minutes available within the 15-minute limit.')
]
(out/'slides.json').write_text(json.dumps(slides,indent=2))
def color(c):return colors.HexColor(c)
def tx(c,x,y,s,size=18,fill='#0e1712',bold=False):
 c.setFillColor(color(fill));c.setFont('MenloDeck' if s=='SMARTCOURT' and size<=20 else 'Court-Bold' if bold else 'Court',size);c.drawString(x,y,s.upper() if bold and size>=29 else s)
def para(c,x,top,w,text,size=18,fill='#0e1712',leading=None):
 p=Paragraph(html.escape(text).replace('\n','<br/>'),ParagraphStyle('x',fontName='Court',fontSize=size,leading=leading or size*1.4,textColor=color(fill)))
 _,h=p.wrap(w,1600);p.drawOn(c,x,top-h);return top-h
c=canvas.Canvas(str(out/'SmartCourt_Judge_Walkthrough.pdf'),pagesize=(960,540))
for i,(title,sub,body,cue) in enumerate(slides):
 c.setFillColor(color('#f8f7f2'));c.rect(0,0,960,540,fill=1,stroke=0)
 c.setFillColor(color('#0e1712'));c.rect(0,458,960,82,fill=1,stroke=0)
 tx(c,42,491,'SMARTCOURT',20,'#c8e667',True)
 tx(c,42,407,title,29,bold=True)
 para(c,42,360,860,sub,24)
 para(c,42,280,850,body,23)
 tx(c,42,32,'Presentation evidence • Submitted pitch deck is a separate document',11)
 tx(c,902,32,str(i+1),12)
 c.showPage()
c.save()
# Foldable or flat, print at actual size. Three columns support the live route.
W,H=2592,1728
c=canvas.Canvas(str(out/'SmartCourt_Poster_36x24.pdf'),pagesize=(W,H))
c.setFillColor(color('#f8f7f2'));c.rect(0,0,W,H,fill=1,stroke=0)
c.setFillColor(color('#0e1712'));c.rect(0,H-340,W,340,fill=1,stroke=0)
tx(c,80,H-125,'SMARTCOURT',84,'#c8e667',True)
tx(c,80,H-210,'AI Assisted Tennis Coach',51,'#ffffff',True)
tx(c,80,H-278,'A training plan from your own tennis playstyle',34,'#f8f7f2')
for x,title in [(80,'THE CUSTOMER'),(928,'THE WORKFLOW'),(1776,'THE EVIDENCE')]:
 tx(c,x,H-424,title,32,bold=True)
 c.setStrokeColor(color('#719460'));c.line(x,H-449,x+736,H-449)
top=H-500
y=para(c,80,top,736,'Juniors who practice regularly and receive little individual coaching',39)
y=para(c,80,y-30,736,'Parents are the proposed payer. School teams and local clubs are routes to reach families.',28)
y=para(c,80,y-60,736,'$19.99 / month',49)
y=para(c,80,y-20,736,'Proposed individual price. Three accepted trial clips help families assess the workflow.',27)
y=para(c,80,y-55,736,'Budget and profit scenario',33)
y=para(c,80,y-25,736,'$14.29 contribution per subscriber at the submitted cost assumptions. A $25 monthly fixed budget gives modeled operating break-even at two accounts.',26)
para(c,80,y-32,736,'These figures are planning inputs. Real costs, paid conversion and retention require records.',24)
y=para(c,928,top,736,'Film one stroke',39)
y=para(c,928,y-24,736,'Use one visible player in a short clip. The prototype estimates movement and ranks stroke labels.',28)
y=para(c,928,y-55,736,'Choose the next practice',39)
y=para(c,928,y-24,736,'Adapt a rule-based activity for solo, partner or group practice. Save the session and export its report.',28)
y=para(c,928,y-55,736,'Inspect the actual evidence',39)
y=para(c,928,y-24,736,'Full model results, every prediction, methods and model weights are available for review.',28)
y=para(c,928,y-50,736,'Full model and tablet model',32)
para(c,928,y-20,736,'The full Python model scores 73.6% on THETIS. The lighter tablet prototype uses pose CNNs and scores 67.5% on that repeated benchmark.',25)
tx(c,1776,top-95,'73.6%',110,bold=True)
y=para(c,1776,top-135,736,'265 / 360 exact strokes recognized',31)
y=para(c,1776,y-20,736,'Macro F1 0.737 • 12 stroke labels',29)
y=para(c,1776,y-55,736,'1,980 clips • 55 participants',30)
y=para(c,1776,y-22,736,'37 training players, 8 validation players and 10 test players. Each person stays in one split.',26)
y=para(c,1776,y-44,736,'Slice serve recognition',31)
y=para(c,1776,y-18,736,'Original model 2/30 → updated model 14/30',28)
para(c,1776,y-34,736,'The test players are reused from the previous release. Phone-video accuracy and the angle, speed, placement and shot-choice targets need separate evaluation.',24)
c.setFillColor(color('#1b6b43'));c.rect(0,0,W,220,fill=1,stroke=0)
tx(c,80,158,'THE NEXT BUSINESS DECISION',29,fill='#c8e667',bold=True)
para(c,80,132,2430,'Run a small local pilot to measure useful reports, repeat uploads and actual price acceptance. Show real respondent counts and payments when collected.',30,fill='#f8f7f2')
tx(c,80,40,'Evidence source: THETIS model results and prediction records • Published pricing and financial scenarios: submitted plan pp. 4, 14–15, 20',20,fill='#f8f7f2')
c.save()
# Offline HTML with keyboard and touch navigation.
sections=''.join(f'<section class="slide" hidden><p class="eyebrow">SmartCourt</p><h1>{html.escape(t)}</h1><h2>{html.escape(s)}</h2><p>{html.escape(b)}</p><details><summary>Presenter cue</summary><p>{html.escape(cue)}</p></details></section>' for t,s,b,cue in slides)
page='''<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>SmartCourt Judge Walkthrough</title><style>@font-face{font-family:Inter;src:url('/assets/fonts/Inter.woff2')}@font-face{font-family:Anton;src:url('/assets/fonts/Anton.woff2')}body{margin:0;background:#f8f7f2;color:#0e1712;font-family:Inter,Arial,sans-serif}h1{font-family:Anton,Arial,sans-serif;text-transform:uppercase;font-weight:400}h2{color:#1b6b43!important}.eyebrow{font-family:Menlo,monospace;color:#1b6b43}.slide{padding:5vw;min-height:65vh;box-sizing:border-box}h1{font-size:clamp(32px,5vw,68px);max-width:1100px}h2{font-size:clamp(24px,3vw,38px);color:#c8e667}p{font-size:clamp(20px,2.2vw,29px);line-height:1.5;max-width:1100px}.eyebrow{font-size:20px;letter-spacing:.12em}nav{display:flex;gap:20px;align-items:center;padding:25px 5vw}button,a{font:inherit;padding:14px;color:#0e1712;background:#c8e667;border:1px solid #0e1712;text-decoration:none;cursor:pointer}details{margin-top:35px}details p{font-size:18px}summary{cursor:pointer}body:fullscreen{overflow:auto}@media print{nav,details{display:none}.slide{display:block!important;break-after:page;min-height:90vh}}</style>'''+sections+'''<nav><button id="prev">Previous</button><span id="count"></span><button id="next">Next</button><button onclick="document.documentElement.requestFullscreen?.()">Full screen</button></nav><script>let i=0;const pages=[...document.querySelectorAll('.slide')];function show(n){i=Math.max(0,Math.min(pages.length-1,n));pages.forEach((p,k)=>p.hidden=k!==i);document.querySelector('#count').textContent=(i+1)+' / '+pages.length}document.querySelector('#prev').onclick=()=>show(i-1);document.querySelector('#next').onclick=()=>show(i+1);document.onkeydown=e=>{if(e.key==='ArrowRight')show(i+1);if(e.key==='ArrowLeft')show(i-1)};show(0);</script></html>'''
(out/'SmartCourt_Offline_Walkthrough.html').write_text(page)
(web/'presentation').mkdir(exist_ok=True)
(web/'presentation/index.html').write_text(page)
for name in ['SmartCourt_Poster_36x24.pdf','SmartCourt_Judge_Walkthrough.pdf','SmartCourt_Offline_Walkthrough.html','Audit_and_Evidence_Plan.md','Presentation_Script.md']:
 shutil.copyfile(out/name,web/'downloads'/name)
print('Created poster, eight-page walkthrough, offline HTML and presentation script')
