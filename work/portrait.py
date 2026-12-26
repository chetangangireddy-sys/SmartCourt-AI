from reportlab.pdfgen.canvas import Canvas
from reportlab.lib.colors import HexColor
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.lib.styles import ParagraphStyle
from reportlab.platypus import Paragraph
from reportlab.graphics.barcode.qr import QrCodeWidget
from reportlab.graphics.shapes import Drawing
from reportlab.graphics import renderPDF
from pathlib import Path
import json,html
p=Path('deliverables/SmartCourt_Competition_Poster.pdf')
c=Canvas(str(p),pagesize=(1728,2592));c.setTitle('SmartCourt | Competition poster');c.scale(2,2)
W,H=864,1296
for name,file in [('Anton','Anton'),('Inter','Inter')]:pdfmetrics.registerFont(TTFont(name,'work/'+file+'.ttf'))
ink='#0E1712';paper='#F8F7F2';green='#1B6B43';lime='#C8E667';grey='#46554A';tint='#E8EDE2'
def rect(x,y,w,h,color):c.setFillColor(HexColor(color));c.rect(x,H-y-h,w,h,fill=1,stroke=0)
def label(x,y,s,n=10,col=green,font='Courier-Bold'):
 c.setFillColor(HexColor(col));c.setFont(font,n);c.drawString(x,H-y-n,s)
def par(x,y,w,s,n=13,col=ink,lead=1.32):
 z=Paragraph(html.escape(s),ParagraphStyle('p',fontName='Inter',fontSize=n,leading=n*lead,textColor=HexColor(col)));_,h=z.wrap(w,1000);z.drawOn(c,x,H-y-h);return y+h
def head(x,y,s,n=23):label(x,y,s,n,ink,'Anton')
def rule(x,y,w):rect(x,y,w,1,green)
def qr(x,y,size,url):
 q=QrCodeWidget(url);a,b,d,e=q.getBounds();dr=Drawing(size,size,transform=[size/(d-a),0,0,size/(e-b),0,0]);dr.add(q);renderPDF.draw(dr,c,x,H-y-size)
rect(0,0,W,H,paper);rect(0,0,W,152,ink)
label(28,17,'INNOVATION PLAN    /    ROCK HILL HIGH SCHOOL',11,lime)
label(26,32,'SMARTCOURT',68,paper,'Anton');label(30,119,'AI ASSISTED TENNIS COACH',13,lime)
par(512,47,320,'A training plan from your own tennis playstyle.',24,paper,1.18)
label(516,122,'CHETAN GANGIREDDY',11,lime)
def band(y,name,tag):
 rect(0,y,W,30,green);label(30,y+6,name,13,'#ffffff','Courier-Bold');label(520,y+7,tag,10,lime)
band(152,'01   THE OPPORTUNITY','WHO PLAYS  /  WHO PAYS')
head(30,194,'The cost of potential');par(30,231,373,'A junior can have court time and a phone, yet still finish practice unsure what to repeat. SmartCourt starts with players who train independently.',15)
head(454,194,'The first customer');par(454,231,376,'North Texas juniors ages 12–18 use the app. Parents decide whether to pay. Teams and academies offer a route to families already playing.',15)
rule(30,320,804);label(30,333,'$90–125',31,green,'Anton');par(31,376,246,'One private lesson hour at a local academy cited in the deck.',12)
label(302,333,'$19.99',31,green,'Anton');par(303,376,238,'Proposed monthly individual plan. Price acceptance needs a paid trial.',12)
label(566,333,'240 players',31,green,'Anton');par(566,376,259,'Illustrative reach: 12 teams × 20 eligible players. Actual rosters still need confirmation.',12)
band(437,'02   FROM STROKE TO PRACTICE','WORKING PROTOTYPE  /  LIVE DEMONSTRATION')
for i,(title,body) in enumerate([('Record','One player, one stroke. The research pipeline samples 24 frames and estimates body landmarks.'),('Recognize','A classifier ranks 12 stroke labels. The tablet demo uses landmark sequences from real recordings.'),('Practice','Review the label, then choose a solo, partner or group drill. The drill follows a rule matched to the stroke.')]):
 x=30+i*273;rect(x,482,257,122,tint);label(x+12,491,str(i+1).zfill(2),12,green);head(x+12,509,title,20);par(x+12,541,234,body,12)
head(30,625,'One clip, three ways to train');par(30,663,368,'A kick serve is the example. Ask the judge to choose the practice setting. A solo player aims at a target. Partners alternate serving and observing. A group rotates roles.',14)
head(452,625,'Why choose this workflow?');par(452,663,377,'The proposed advantage over standalone video review is a specific next activity. A fair test gives both tools the same clip and times how long a player takes to select a useful drill.',14)
band(753,'03   WHAT THE MODEL MEASURED','THETIS  /  55 PLAYERS  /  1,980 CLIPS')
head(30,798,'Stroke recognition');label(30,837,'CORRECT LABELS ON 360 TEST CLIPS',10)
for i,(s,n,col) in enumerate([('Original CNN',239,'#90A893'),('Full ensemble',265,green),('Tablet classifier',243,'#60803D')]):
 y=863+i*35;label(30,y,s,12,ink,'Inter');rect(145,y+3,189,10,tint);rect(145,y+3,189*n/360,10,col);label(344,y-2,f'{n}/360',12,ink,'Courier-Bold')
par(30,974,370,'37 players for training, 8 for tuning, 10 for testing. This reused benchmark measures research clips. Phone accuracy needs a fresh test.',12)
head(453,798,'A miss worth showing');par(453,837,370,'On the challenge clip, the compact model calls a two-handed backhand an open-stance forehand. The demo reveals both labels so a player can review the error.',14)
label(453,931,'MACRO F1  /  EQUAL WEIGHT PER STROKE',10)
par(453,952,374,'Full model 0.737  •  Tablet 0.673. Ball speed, placement and tactical coaching await independent measurements.',13)
band(1042,'04   CAN IT WORK AS A BUSINESS?','UNIT ECONOMICS  /  PILOT DECISION')
head(30,1090,'Two paid accounts');par(30,1129,368,'At $19.99 each, less $5.70 direct cost per account and $25 monthly fixed cost, modeled operating profit is $3.58. The $174 startup budget is recovered separately.',13)
head(453,1090,'What would justify a pilot?');par(453,1129,370,'Verify eligible rosters. Record eligible offers, paid starts and renewals. At 20% conversion, 48 of 240 players would subscribe. That is a scenario until families actually buy.',13)
rect(0,1220,W,76,ink);rect(24,1227,62,62,'#ffffff');qr(24,1227,62,'https://smartcourt-project-evidence.notablemars3.chatgpt.site/courtside/index.html');label(101,1230,'TRY THE THREE-CLIP TABLET DEMO',14,lime);par(101,1253,718,'Sources: Gourgari et al. (2013), THETIS dataset; SmartCourt benchmark and submitted cost model; Lakes Tennis Academy rates cited in the deck. Full methods and citations on the evidence site.',10,paper)
c.showPage();c.save()
