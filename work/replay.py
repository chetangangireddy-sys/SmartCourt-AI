from PIL import Image,ImageDraw,ImageFont
from pathlib import Path
import json,subprocess
folder=Path('site/.sites-checkout/public/courtside')
rows=json.loads((folder/'samples.json').read_text())
anton=lambda n:ImageFont.truetype('work/Anton.ttf',n)
inter=lambda n:ImageFont.truetype('work/Inter.ttf',n)
proc=subprocess.Popen(['ffmpeg','-loglevel','error','-y','-f','rawvideo','-pix_fmt','rgb24','-s','960x540','-r','20','-i','-','-an','-c:v','libx264','-preset','veryfast','-crf','24','-pix_fmt','yuv420p','-movflags','+faststart','deliverables/SmartCourt_Demo_Replay.mp4'],stdin=subprocess.PIPE)
shots=['Flat forehand','Kick serve','Two-handed backhand'];guesses=['Flat forehand','Kick serve','Open-stance forehand']
for i,s in enumerate(rows):
 raw=subprocess.check_output(['ffmpeg','-loglevel','error','-i',str(folder/(s['id']+'.mp4')),'-vf','scale=480:360','-pix_fmt','rgb24','-f','rawvideo','-'])
 frames=[Image.frombytes('RGB',(480,360),raw[j:j+518400]) for j in range(0,len(raw),518400)]
 for t in range(180):
  im=Image.new('RGB',(960,540),'#f8f7f2');d=ImageDraw.Draw(im);d.rectangle((0,0,960,91),fill='#0e1712');d.text((24,12),'SMARTCOURT',font=anton(44),fill='#c8e667');d.text((650,32),'RECORDED DEMO REPLAY',font=inter(19),fill='white')
  frame=frames[min(len(frames)-1,t*len(frames)//115)].copy();frame.thumbnail((540,370));im.paste(frame,(24,115));d.text((583,110),'CLIP '+str(i+1)+' / 3',font=inter(18),fill='#1b6b43')
  d.text((583,153),'Watch the stroke' if t<72 else 'Model prediction',font=anton(31),fill='#0e1712')
  if t>=72:
   d.text((583,211),guesses[i],font=inter(21),fill='#1b6b43');d.text((583,264),'Dataset label',font=anton(26),fill='#0e1712');d.text((583,311),shots[i],font=inter(20),fill='#0e1712');d.text((583,362),'Labels match.' if i<2 else 'Review the missed stroke.',font=inter(18),fill='#1b6b43')
  d.rectangle((0,468,960,540),fill='#1b6b43');d.text((24,484),'THETIS  /  '+s['stem']+'     •     Compact tablet classifier',font=inter(21),fill='white');proc.stdin.write(im.tobytes())

proc.stdin.close();assert proc.wait()==0
