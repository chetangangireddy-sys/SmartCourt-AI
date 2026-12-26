"""
Build the print-ready 24 x 36 inch (1728 x 2592 pt) SmartCourt DECA Competition Poster.
Outputs:
  - deliverables/SmartCourt_Competition_Poster.pdf
  - deliverables/SmartCourt_Competition_Poster.png
"""
from pathlib import Path
import fitz  # PyMuPDF for high-res PNG export
from reportlab.pdfgen import canvas
from reportlab.lib import colors
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.graphics.barcode import qr
from reportlab.graphics import renderPDF
from reportlab.graphics.shapes import Drawing

ROOT = Path('/Users/rajeshgangireddy/Downloads/SmartCourt-DECA')
OUT_PDF = ROOT / 'deliverables' / 'SmartCourt_Competition_Poster.pdf'
OUT_PNG = ROOT / 'deliverables' / 'SmartCourt_Competition_Poster.png'
LOGO_PATH = ROOT / 'site/.sites-checkout/public/assets/Smart_Court_Logo.png'

# 24 x 36 inches at 72 pt/inch
PW, PH = 1728.0, 2592.0

# Brand Palette
C_INK = colors.HexColor('#0E1712')
C_FOREST_DARK = colors.HexColor('#163326')
C_FOREST = colors.HexColor('#1B6B43')
C_LIME = colors.HexColor('#C8E667')
C_CREAM = colors.HexColor('#F8F7F2')
C_CARD = colors.HexColor('#FFFFFF')
C_MINT = colors.HexColor('#EDF1E6')
C_BORDER = colors.HexColor('#C1C9BC')
C_MUTED = colors.HexColor('#4A5C50')
C_WARN = colors.HexColor('#B43B2E')
C_WARN_BG = colors.HexColor('#FCEEEB')

# Fonts
pdfmetrics.registerFont(TTFont('Anton', str(ROOT / 'work/Anton.ttf')))
pdfmetrics.registerFont(TTFont('Body', '/System/Library/Fonts/Supplemental/Arial.ttf'))
pdfmetrics.registerFont(TTFont('BodyBold', '/System/Library/Fonts/Supplemental/Arial Bold.ttf'))
pdfmetrics.registerFont(TTFont('Mono', '/System/Library/Fonts/Supplemental/Courier New Bold.ttf'))


def wrap_lines(c, text, font_name, font_size, max_w):
    words = text.split()
    lines, cur = [], ''
    for w in words:
        cand = (cur + ' ' + w).strip()
        if c.stringWidth(cand, font_name, font_size) <= max_w:
            cur = cand
        else:
            if cur:
                lines.append(cur)
            cur = w
    if cur:
        lines.append(cur)
    return lines


def draw_para(c, x, y_top, text, font_name='Body', font_size=19, color=C_INK, max_w=440, leading=24):
    """Draw wrapped text top-down starting at y_top (baseline = y_top - font_size). Returns next y."""
    c.setFont(font_name, font_size)
    c.setFillColor(color)
    y = y_top - font_size
    for ln in wrap_lines(c, text, font_name, font_size, max_w):
        c.drawString(x, y, ln)
        y -= leading
    return y + font_size


def draw_card(c, x, y_bottom, w, h, fill=C_CARD, stroke=C_BORDER, radius=10, stroke_w=1.5):
    c.saveState()
    c.setFillColor(fill)
    c.setStrokeColor(stroke if stroke else fill)
    c.setLineWidth(stroke_w if stroke else 0)
    c.roundRect(x, y_bottom, w, h, radius, fill=1, stroke=1 if stroke else 0)
    c.restoreState()


def draw_pill(c, x, y_bottom, text, bg=C_FOREST_DARK, fg=C_LIME, font_size=13, pad_x=12, h=26):
    tw = c.stringWidth(text, 'BodyBold', font_size)
    pw = tw + pad_x * 2
    c.saveState()
    c.setFillColor(bg)
    c.roundRect(x, y_bottom, pw, h, h / 2.0, fill=1, stroke=0)
    c.setFillColor(fg)
    c.setFont('BodyBold', font_size)
    c.drawString(x + pad_x, y_bottom + (h - font_size) / 2.0 + 2, text)
    c.restoreState()
    return pw


def draw_vertical_tab(c, x, y_bottom, w, h, label, bg=C_FOREST_DARK, fg=C_LIME):
    draw_card(c, x, y_bottom, w, h, fill=bg, stroke=None, radius=16)
    c.saveState()
    cx = x + w / 2.0 + 10
    cy = y_bottom + h / 2.0
    c.translate(cx, cy)
    c.rotate(90)
    c.setFont('Anton', 34)
    c.setFillColor(fg)
    c.drawCentredString(0, 0, label)
    c.restoreState()


def draw_subhead(c, x, y_top, text, color=C_FOREST, size=20):
    c.setFont('BodyBold', size)
    c.setFillColor(color)
    c.drawString(x, y_top - size, text)
    return y_top - size - 10


def build_poster():
    OUT_PDF.parent.mkdir(parents=True, exist_ok=True)
    c = canvas.Canvas(str(OUT_PDF), pagesize=(PW, PH))
    c.setTitle('SmartCourt DECA Competition Poster (24x36)')
    c.setAuthor('Chetan Gangireddy - Rock Hill High School')

    # Background + outer clean border
    c.setFillColor(C_CREAM)
    c.rect(0, 0, PW, PH, fill=1, stroke=0)
    c.setStrokeColor(C_INK)
    c.setLineWidth(3)
    c.rect(36, 36, PW - 72, PH - 72, fill=0, stroke=1)

    # =========================================================================
    # TOP HEADER BAND (y: 2262 .. 2538)
    # =========================================================================
    # Logo badge on left
    draw_card(c, 58, 2292, 228, 228, fill=C_INK, stroke=C_LIME, radius=24, stroke_w=3)
    c.drawImage(str(LOGO_PATH), 72, 2306, width=200, height=200, mask='auto')

    # Main Title (Anton natural proportions)
    c.setFillColor(C_INK)
    c.setFont('Anton', 124)
    c.drawString(312, 2418, 'SMARTCOURT')

    # Descriptor + Tagline
    c.setFillColor(C_FOREST)
    c.setFont('BodyBold', 26)
    c.drawString(314, 2376, 'AI Assisted Tennis Coach  ·  "A training plan from your own tennis playstyle."')

    # Presenter info right-aligned (keep only name as requested)
    c.setFillColor(C_INK)
    c.setFont('BodyBold', 24)
    c.drawRightString(1668, 2494, 'Chetan Gangireddy')

    # 4 At-a-Glance Hero Key Numbers (y: 2292 .. 2358)
    hero_stats = [
        ('$19.99 / mo', 'PROPOSED PLAN (VS. $90-$125/HR)'),
        ('265 / 360', 'FULL MODEL CORRECT (73.6%)'),
        ('4 of 20', 'TARGET PILOT PAID STARTS'),
        ('$260.80 / mo', 'PROJ. PROFIT @ 20 PAID ACCTS'),
    ]
    hx = 312
    hw = 324
    for val, lbl in hero_stats:
        draw_card(c, hx, 2292, hw, 68, fill=C_FOREST_DARK, stroke=C_LIME, radius=10, stroke_w=1.5)
        c.setFillColor(C_LIME)
        c.setFont('BodyBold', 24)
        c.drawString(hx + 14, 2328, val)
        c.setFillColor(C_CREAM)
        c.setFont('BodyBold', 12)
        c.drawString(hx + 14, 2304, lbl)
        hx += hw + 14

    c.setStrokeColor(C_INK)
    c.setLineWidth(2.5)
    c.line(58, 2272, 1670, 2272)

    # =========================================================================
    # BAND 1 — THE OPPORTUNITY (y: 1554 .. 2254, height 700)
    # =========================================================================
    draw_vertical_tab(c, 58, 1554, 64, 700, 'T H E   O P P O R T U N I T Y', bg=C_FOREST_DARK, fg=C_LIME)

    # Col 1 (x: 144 .. 622, w=478): North Texas Player Problem, Djokovic (1 sentence), Customer Diagram
    draw_subhead(c, 144, 2248, 'POTENTIAL VS. THE COACHING BUDGET', C_FOREST, 18.5)
    draw_card(c, 144, 1998, 478, 212, fill=C_CARD, stroke=C_BORDER, radius=10)
    y_in = draw_para(
        c, 162, 2196,
        'North Texas player question (illustrative): "I can see that my return landed short. What should I practice tomorrow if I have one partner and ten minutes?" Built first for independent juniors without regular private lessons.',
        'Body', 16.5, C_INK, 442, 21
    )
    draw_para(
        c, 162, y_in - 8,
        'Origin: Novak Djokovic\'s family borrowed money for academy access—prompting SmartCourt\'s focus on affordable coaching.',
        'BodyBold', 15.5, C_FOREST, 442, 20
    )

    # Customer Role Diagram (User / Buyer / Channel)
    draw_subhead(c, 144, 1982, 'WHO USES, PAYS & DISTRIBUTES', C_FOREST, 18.5)
    roles = [
        ('USER', 'Independent North Texas junior (ages 12-18)', C_MINT, C_INK),
        ('BUYER', 'Parent / guardian deciding whether to buy', C_FOREST_DARK, C_LIME),
        ('CHANNEL', 'School teams & academies (+ adult rec secondary)', C_CARD, C_FOREST),
    ]
    ry = 1888
    for tag, desc, bg, fg in roles:
        draw_card(c, 144, ry, 478, 54, fill=bg, stroke=C_BORDER if bg != C_FOREST_DARK else C_LIME, radius=8)
        c.setFont('BodyBold', 14.5)
        c.setFillColor(fg)
        c.drawString(160, ry + 31, tag)
        c.setFont('Body', 16)
        c.setFillColor(C_CREAM if bg == C_FOREST_DARK else C_INK)
        c.drawString(160, ry + 11, desc)
        ry -= 62

    # Illustrative Family Scenario (Parent + Student quotes, 0 live purchases)
    draw_card(c, 144, 1554, 478, 192, fill=C_INK, stroke=C_LIME, radius=10, stroke_w=1.5)
    c.setFont('BodyBold', 13.5)
    c.setFillColor(C_LIME)
    c.drawString(162, 1720, 'ILLUSTRATIVE FAMILY SCENARIO (0 LIVE PURCHASES)')
    draw_para(
        c, 162, 1700,
        'Parent quote (illustrative): "$19.99/mo lets us see what our junior practiced between clinics before buying more $110 lessons."',
        'Body', 14.5, C_CREAM, 442, 20
    )
    draw_para(
        c, 162, 1622,
        'Student quote (illustrative): "Switching one forehand cue into a 10-min partner drill beats guessing after practice."',
        'BodyBold', 14.5, C_LIME, 442, 19
    )

    # Col 2 (x: 644 .. 1152, w=508): Visual Cost Comparison
    draw_subhead(c, 644, 2248, 'LOCAL PRICE COMPARISON (FRISCO, TX)', C_FOREST, 18.5)
    draw_card(c, 644, 1824, 508, 386, fill=C_CARD, stroke=C_BORDER, radius=10)
    c.setFont('Body', 14.5)
    c.setFillColor(C_MUTED)
    c.drawString(664, 2184, 'Source: lakestennis.com/private-lessons.html (Published Member Rates)')

    # Visual Horizontal Bar Chart
    bars = [
        ('4 Private Lessons (1 hr ea.)', '$360 - $500 / mo', 1.0, C_MUTED, 'Buys 4 in-person coach hours'),
        ('1 Private Lesson (Member)', '$90 - $125 / hr', 0.28, C_FOREST, 'Buys 1 in-person coach hour'),
        ('SmartCourt Proposed Plan', '$19.99 / mo', 0.08, C_LIME, '16-22% of 1 hr · Up to 30 clips, cues, drills & retest'),
    ]
    by = 2094
    for title_b, price_b, ratio, col, buys in bars:
        c.setFont('BodyBold', 16.5)
        c.setFillColor(C_INK)
        c.drawString(664, by + 42, title_b)
        c.drawRightString(1132, by + 42, price_b)
        # Track
        c.setFillColor(C_MINT)
        c.roundRect(664, by + 16, 468, 20, 6, fill=1, stroke=0)
        # Bar
        bw = max(36, 468 * ratio)
        c.setFillColor(col)
        c.roundRect(664, by + 16, bw, 20, 6, fill=1, stroke=0)
        c.setFont('Body', 14.5)
        c.setFillColor(C_MUTED)
        c.drawString(664, by - 3, buys)
        by -= 90

    # Fair comparison note (restores primary independent junior customer)
    draw_card(c, 664, 1834, 468, 64, fill=C_MINT, stroke=None, radius=8)
    draw_para(
        c, 676, 1888,
        'Fair comparison: Live coaches adjust tactics live; SmartCourt gives juniors a drill they can run independently, even if they\'ve never taken a private lesson.',
        'Body', 13.5, C_INK, 444, 17
    )

    # Col 2 Bottom: Auditable Local Market Arithmetic
    draw_card(c, 644, 1554, 508, 250, fill=C_CARD, stroke=C_BORDER, radius=10)
    c.setFont('BodyBold', 16.5)
    c.setFillColor(C_FOREST)
    c.drawString(664, 1776, 'AUDITABLE MARKET SIZING (FRISCO ISD)')
    c.setFont('Body', 13.5)
    c.setFillColor(C_MUTED)
    c.drawString(664, 1752, '12 teams (Athletics Comm., Sept 21, 2026); Rock Hill HS is Prosper ISD.')
    mkt_rows = [
        ('Modeled pool (12 teams x 20)', '240 players (20/team assumed)'),
        ('Annual ceiling (240 x $19.99 x 12)', '$57,571.20 / yr (Proj.)'),
        ('20% conversion (48 accounts)', '$11,514.24 / yr (Proj.)'),
        ('First pilot funnel', 'Plan: invite 20 families; target 4 paid starts'),
    ]
    my = 1712
    for k_m, v_m in mkt_rows:
        c.setFont('BodyBold', 14)
        c.setFillColor(C_INK)
        c.drawString(664, my, k_m)
        c.setFont('BodyBold', 14)
        c.setFillColor(C_FOREST if '$' in v_m or '4 paid' in v_m else C_MUTED)
        c.drawRightString(1134, my, v_m)
        my -= 40

    # Col 3 (x: 1174 .. 1670, w=496): What Would Make a Family Come Back?
    draw_subhead(c, 1174, 2248, 'WHAT WOULD MAKE A FAMILY COME BACK?', C_FOREST, 18.5)
    draw_card(c, 1174, 1554, 496, 656, fill=C_CARD, stroke=C_BORDER, radius=10)
    c.setFont('BodyBold', 14)
    c.setFillColor(C_FOREST)
    c.drawString(1194, 2186, 'Player leaves with a runnable drill; parent sees if they tried it again.')
    opp_blocks = [
        ('1. ACCESS WITHOUT $100/HR LESSONS', 'Families can test 3 accepted clips free (0 credits charged if pose visibility < 50%) before choosing the $19.99/mo plan.', C_MINT),
        ('2. BUILT FOR PHONES ALREADY IN THE BAG', 'No wrist sensors or special cameras. Film 30-60 fps from side/45 deg on a fence or tripod, trim to 1 swing or short rally, and review.', C_CARD),
        ('3. ONE CUE + ADAPTED DRILL + RETEST', 'SmartCourt connects a selected point to a drill the player can do with the time and partner available—then checks the retest.', C_MINT),
        ('4. JUNIOR SAFETY & PARENT BUYER FIT', 'Independent under-13 sign-ups blocked; ages 13-17 require guardian email & consent. Videos stay in-browser by default.', C_CARD),
    ]
    oy = 2038
    for bt, bd, bg in opp_blocks:
        draw_card(c, 1194, oy, 456, 130, fill=bg, stroke=C_BORDER, radius=8)
        c.setFont('BodyBold', 15.5)
        c.setFillColor(C_FOREST)
        c.drawString(1210, oy + 102, bt)
        draw_para(c, 1210, oy + 92, bd, 'Body', 16, C_INK, 424, 20)
        oy -= 150

    c.setStrokeColor(C_INK)
    c.setLineWidth(2)
    c.line(58, 1532, 1670, 1532)

    # =========================================================================
    # BAND 2 — THE PRODUCT (y: 814 .. 1514, height 700)
    # =========================================================================
    draw_vertical_tab(c, 1606, 814, 64, 700, 'T H E   P R O D U C T', bg=C_INK, fg=C_LIME)

    # Col 1 (x: 58 .. 634, w=576): Illustrated Player Story & Half-Court Drill (Point-to-Figure #2)
    draw_subhead(c, 58, 1508, 'ONE PARTNER. TEN MINUTES. WHAT DO I PRACTICE?', C_FOREST, 18.5)
    draw_card(c, 58, 814, 576, 656, fill=C_CARD, stroke=C_FOREST, radius=10, stroke_w=2)

    # Half-court vector illustration (top left inside card)
    cx0, cy0, cw0, ch0 = 80, 1080, 265, 360
    draw_card(c, cx0, cy0, cw0, ch0, fill=C_FOREST_DARK, stroke=C_LIME, radius=10, stroke_w=1.5)
    # Court lines
    px, py, pw, ph = cx0 + 26, cy0 + 28, cw0 - 52, ch0 - 56
    c.setFillColor(C_FOREST)
    c.rect(px, py, pw, ph, fill=1, stroke=0)
    # Shaded Deep Target Zone (between service line and baseline at top)
    serv_y = py + int(ph * 0.42)
    c.setFillColor(colors.HexColor('#2E8B57'))
    c.rect(px, serv_y + 72, pw, ph - (serv_y - py) - 72, fill=1, stroke=0)
    c.setFillColor(C_LIME)
    c.setFont('BodyBold', 12)
    c.drawCentredString(px + pw / 2, py + ph - 26, 'DEEP TARGET ZONE (GOAL: 8/10)')

    c.setStrokeColor(colors.white)
    c.setLineWidth(2)
    c.rect(px, py, pw, ph, fill=0, stroke=1)
    # Service line + center line + net at bottom edge
    c.line(px, serv_y + 72, px + pw, serv_y + 72)
    c.line(px + pw / 2, py, px + pw / 2, serv_y + 72)
    c.setStrokeColor(C_LIME)
    c.setLineWidth(3)
    c.line(px - 8, py + 14, px + pw + 8, py + 14)
    c.setFont('BodyBold', 11)
    c.drawString(px + 6, py + 20, 'NET')

    # Short return landing short (Red dot + white label)
    c.setFillColor(C_WARN)
    c.circle(px + pw * 0.35, py + ph * 0.32, 8, fill=1, stroke=0)
    c.setFillColor(colors.white)
    c.setFont('BodyBold', 12)
    c.drawString(px + pw * 0.35 + 12, py + ph * 0.32 - 4, 'Short return')

    # Deep crosscourt target dot (Lime)
    c.setFillColor(C_LIME)
    c.circle(px + pw * 0.72, py + ph * 0.78, 9, fill=1, stroke=0)
    c.setFont('BodyBold', 12)
    c.drawString(px + pw * 0.72 - 64, py + ph * 0.78 - 18, 'Deep goal')

    c.setFont('BodyBold', 11.5)
    c.setFillColor(C_CREAM)
    c.drawCentredString(cx0 + cw0 / 2, cy0 + 9, 'Illustrative drill (goal, not reported outcome)')

    # 5-Step Sequence beside court (x: 362 .. 618)
    seq = [
        '1. The miss: Mark short return inside service line.',
        '2. The question: Ask what to do with 1 partner & 10 min.',
        '3. The drill: Partner feeds 10 balls; aim 8/10 deep.',
        '4. The retest: Repeat 10 comparable feeds & count deep.',
        'Illustrative scorecard: Baseline ___/10 -> Retest ___/10',
    ]
    sy = 1435
    c.setFont('BodyBold', 16)
    c.setFillColor(C_FOREST)
    c.drawString(362, sy, '10-MINUTE PARTNER DRILL')
    sy -= 28
    for sline in seq:
        sy = draw_para(c, 362, sy, sline, 'Body', 15.5, C_INK, 254, 21) - 10

    # Three short captions right below sequence
    c.setFont('BodyBold', 12.5)
    c.setFillColor(C_MUTED)
    c.drawString(362, 1134, 'Model output: predicted stroke')
    c.drawString(362, 1114, 'Manual input: corners & bounces')
    c.drawString(362, 1094, 'Practice goal: 8/10 deep returns')

    # Solo + Group adaptations below court
    draw_card(c, 80, 945, 534, 114, fill=C_MINT, stroke=C_BORDER, radius=8)
    c.setFont('BodyBold', 16)
    c.setFillColor(C_FOREST)
    c.drawString(96, 1034, 'SOLO & GROUP ADAPTATIONS (SAME CUE)')
    draw_para(c, 96, 1022, 'Solo: Wall target above tape line (3 x 10 clean catches).  Group: 3-player rotation—feeder, returner, and depth observer.', 'Body', 16.5, C_INK, 502, 21)

    draw_card(c, 80, 830, 534, 96, fill=C_FOREST_DARK, stroke=None, radius=8)
    draw_para(c, 96, 910, 'Example practice cue: "Turn shoulders early and contact out in front." Eight of ten deep is the drill goal, not a claimed test improvement.', 'BodyBold', 16, C_LIME, 502, 21)

    # Col 2 (x: 656 .. 1136, w=480): Technology Contribution & Restraint
    draw_subhead(c, 656, 1508, 'TECH STACK & WHAT IS MANUAL', C_FOREST, 18.5)
    draw_card(c, 656, 1106, 480, 364, fill=C_CARD, stroke=C_BORDER, radius=10)
    draw_para(
        c, 676, 1450,
        'Pretrained MediaPipe estimates 3D body landmarks. A temporal classifier scores 12 strokes from motion across frames. The web studio pairs replay, a shot timeline, a calibrated court display, an adapted drill, and session-aware chat.',
        'Body', 17.5, C_INK, 440, 22
    )

    # Legend: Measured / Manual / Illustrative
    leg = [
        ('MEASURED OUTPUT', 'MediaPipe landmarks, 12-stroke class, >=50% gate', C_FOREST_DARK, C_LIME),
        ('MANUAL INPUT', '4-corner calibration, bounce dots & tracking overlay', C_MINT, C_INK),
        ('ILLUSTRATIVE FEATURE', 'Deep-return drill goal & coach chat scenario', C_CARD, C_FOREST),
    ]
    ly = 1280
    for tag, txt, bg, fg in leg:
        draw_card(c, 676, ly, 440, 52, fill=bg, stroke=C_BORDER, radius=6)
        c.setFont('BodyBold', 13.5)
        c.setFillColor(fg)
        c.drawString(688, ly + 31, tag)
        c.setFont('Body', 14)
        c.setFillColor(C_CREAM if bg == C_FOREST_DARK else C_INK)
        c.drawString(688, ly + 11, txt)
        ly -= 58

    # How We Measure Progress Card (Col 2 bottom) — green border matching player story
    draw_card(c, 656, 814, 480, 268, fill=C_MINT, stroke=C_FOREST, radius=10, stroke_w=2)
    c.setFont('BodyBold', 17.5)
    c.setFillColor(C_FOREST)
    c.drawString(676, 1048, 'HOW WE MEASURE PROGRESS')
    draw_para(
        c, 676, 1014,
        'The demo shows a 25 deg change in elbow angle. To check whether the player\'s returns improved, count how many of ten land past the service line before and after the drill.',
        'Body', 17, C_INK, 440, 24
    )
    draw_para(
        c, 676, 886,
        'Player-relevant outcome: Deep returns under comparable camera & feed conditions.',
        'BodyBold', 16, C_FOREST_DARK, 440, 22
    )

    # Col 3 (x: 1158 .. 1584, w=426): Competitive Comparison
    draw_subhead(c, 1158, 1508, 'COMPETITIVE COMPARISON', C_FOREST, 20)
    draw_card(c, 1158, 814, 426, 656, fill=C_CARD, stroke=C_BORDER, radius=10)

    comp = [
        ('SwingVision', 'Match review, shot speed/depth stats, and rally highlights (Apple app).'),
        ('SevenSix', 'Stroke mechanics, timing, impact, and iPhone visual feedback.'),
        ('TennisCoach.app', 'Browser stroke feedback, AI chat, and training plans.'),
        ('SmartCourt (Proposed)', 'Connects 1 specific point -> 1 practice priority -> Solo/Partner/Group drill sized to available time -> same-angle retest.'),
    ]
    cy_c = 1340
    for cname, cdesc in comp:
        is_sc = 'SmartCourt' in cname
        draw_card(c, 1176, cy_c, 390, 114 if is_sc else 102, fill=C_MINT if is_sc else C_CARD, stroke=C_FOREST if is_sc else C_BORDER, radius=8, stroke_w=2 if is_sc else 1)
        c.setFont('BodyBold', 17)
        c.setFillColor(C_FOREST if is_sc else C_INK)
        c.drawString(1192, cy_c + (84 if is_sc else 74), cname)
        draw_para(c, 1192, cy_c + (74 if is_sc else 64), cdesc, 'Body', 15.5, C_INK, 358, 19)
        cy_c -= (126 if is_sc else 114)

    draw_card(c, 1176, 832, 390, 134, fill=C_INK, stroke=None, radius=8)
    c.setFont('BodyBold', 14.5)
    c.setFillColor(C_LIME)
    c.drawString(1192, 940, 'BENCHMARK TO TEST (60s TARGET)')
    draw_para(
        c, 1192, 926,
        '"How quickly can a player use this clip to choose a relevant drill for one partner and ten minutes?" (60-sec target; no head-to-head accuracy claimed.)',
        'Body', 15, C_CREAM, 358, 19
    )

    c.setStrokeColor(C_INK)
    c.setLineWidth(2)
    c.line(58, 792, 1670, 792)

    # =========================================================================
    # BAND 3 — THE EVIDENCE (y: 66 .. 774, height 708)
    # =========================================================================
    draw_vertical_tab(c, 58, 66, 64, 708, 'T H E   E V I D E N C E', bg=C_FOREST, fg=C_CREAM)

    # Col 1 (x: 144 .. 758, w=614): Largest Results Graphic + Verified Class Table (Point-to-Figure #3)
    draw_subhead(c, 144, 768, 'MEASURED STROKE RECOGNITION (360 HELD-OUT THETIS CLIPS)', C_FOREST, 19)
    draw_card(c, 144, 66, 614, 666, fill=C_CARD, stroke=C_BORDER, radius=10)

    # 3-Bar Model Chart
    models = [
        ('Original CNN (v1)', 239, 0.664, None, C_MUTED),
        ('Browser v3 Pure-Pose', 261, 0.725, '0.724 F1', C_FOREST),
        ('Full Python Model (v2)', 265, 0.736, '0.737 F1', C_LIME),
    ]
    my_b = 656
    for mname, corr, acc, f1s, col in models:
        c.setFont('BodyBold', 17)
        c.setFillColor(C_INK)
        c.drawString(166, my_b + 26, mname)
        stat_str = f'{corr} / 360 ({acc*100:.1f}%)' + (f' · {f1s}' if f1s else '')
        c.drawRightString(738, my_b + 26, stat_str)
        c.setFillColor(C_MINT)
        c.roundRect(166, my_b, 572, 20, 6, fill=1, stroke=0)
        c.setFillColor(col)
        c.roundRect(166, my_b, 572 * acc, 20, 6, fill=1, stroke=0)
        my_b -= 56

    # Takeaway + Benchmark Split note
    draw_card(c, 166, 460, 572, 66, fill=C_FOREST_DARK, stroke=None, radius=8)
    draw_para(
        c, 180, 516,
        '"The full model correctly classified 265 of 360 research clips across 12 strokes" (+26 over v1; 10 held-out players reused across versions; outdoor phone video is separate).',
        'BodyBold', 14.5, C_LIME, 544, 18
    )

    # Success & Failure + 2 Real Demo Frames + Verified Class Results Table
    c.setFont('BodyBold', 14)
    c.setFillColor(C_FOREST)
    c.drawString(166, 434, 'ONE SUCCESS, ONE FAILURE (ACTUAL DEMO FRAMES) & CLASS RESULTS (v2, n=30)')

    draw_card(c, 166, 356, 200, 68, fill=C_MINT, stroke=C_FOREST, radius=6)
    draw_para(c, 174, 416, 'Success: Slice serves rose 2/30 -> 14/30 (46.7%).', 'BodyBold', 13.5, C_INK, 184, 17)

    # Failure box with 2 real frames from review.mp4 (p26_backhand2h_s1)
    draw_card(c, 376, 356, 362, 68, fill=C_WARN_BG, stroke=C_WARN, radius=6)
    f1_path = '/Users/rajeshgangireddy/.gemini/antigravity/brain/5589bd3b-3698-467a-9999-5940638cdcd0/scratch/clips/review/f_0018.png'
    f2_path = '/Users/rajeshgangireddy/.gemini/antigravity/brain/5589bd3b-3698-467a-9999-5940638cdcd0/scratch/clips/review/f_0042.png'
    c.drawImage(f1_path, 384, 364, width=68, height=52)
    c.drawImage(f2_path, 458, 364, width=68, height=52)
    c.setFont('BodyBold', 12.5)
    c.setFillColor(C_WARN)
    c.drawString(534, 405, 'Model: open-stance forehand')
    c.setFillColor(C_INK)
    c.drawString(534, 387, 'Dataset: two-handed backhand')
    c.setFont('Body', 11.5)
    c.drawString(534, 369, '1-tap override before drill.')

    # Compact verified class table
    cls_rows = [
        ('One-Handed Backhand', '100.0% (30/30)', '0.94'),
        ('Open-Stance Forehand', '90.0% (27/30)', '0.83'),
        ('Two-Handed Backhand', '86.7% (26/30)', '0.85'),
        ('Flat Forehand / Forehand Slice', '83.3% (25/30)', '0.85 / 0.77'),
        ('Slice Serve (hardest serve)', '46.7% (14/30)', '0.54'),
    ]
    ty = 326
    c.setFont('BodyBold', 14)
    c.setFillColor(C_MUTED)
    c.drawString(168, ty, 'THETIS STROKE CLASS (v2 TEST)')
    c.drawString(465, ty, 'RECALL')
    c.drawRightString(736, ty, 'F1')
    ty -= 24
    for cname, rec, f1v in cls_rows:
        c.setStrokeColor(C_BORDER)
        c.setLineWidth(0.8)
        c.line(166, ty + 15, 738, ty + 15)
        c.setFont('Body', 14.5)
        c.setFillColor(C_INK)
        c.drawString(168, ty, cname)
        c.drawString(465, ty, rec)
        c.drawRightString(736, ty, f1v)
        ty -= 26

    # Boundary Caption at bottom of Col 1
    draw_card(c, 166, 82, 572, 92, fill=C_INK, stroke=None, radius=8)
    draw_para(
        c, 180, 164,
        'Plain-English boundary: "46 of 50 frames had usable pose tracking in one run"—separate from stroke accuracy. Phase F1 (>=0.90) & angle error (<=8 deg) remain Pilot targets.',
        'Body', 14.5, C_CREAM, 544, 19
    )

    # Col 2 (x: 780 .. 1218, w=438): Side-by-Side 4-Account Pilot vs 20-Account Projection
    draw_subhead(c, 780, 768, 'WHAT THE BUSINESS EARNS (4 vs. 20 PAID)', C_FOREST, 18.5)
    draw_card(c, 780, 396, 438, 336, fill=C_CARD, stroke=C_FOREST, radius=10, stroke_w=2)

    # Header row for side-by-side 4 vs 20 ledger
    c.setFont('BodyBold', 14)
    c.setFillColor(C_MUTED)
    c.drawString(800, 704, 'MONTHLY ITEM')
    c.drawRightString(1088, 704, '4 PILOT')
    c.drawRightString(1198, 704, '20 ACCTS')

    ledger = [
        ('Revenue ($19.99/acct)', '$79.96', '$399.80', C_INK),
        ('Direct costs ($5.70/acct)', '-$22.80', '-$114.00', C_MUTED),
        ('Monthly fixed costs', '-$25.00', '-$25.00', C_MUTED),
    ]
    ly = 668
    for l_lbl, l_4, l_20, l_col in ledger:
        c.setFont('Body', 16)
        c.setFillColor(l_col)
        c.drawString(800, ly, l_lbl)
        c.setFont('Mono', 17)
        c.drawRightString(1088, ly, l_4)
        c.drawRightString(1198, ly, l_20)
        ly -= 36

    c.setStrokeColor(C_INK)
    c.setLineWidth(2)
    c.line(800, ly + 18, 1198, ly + 18)

    c.setFont('BodyBold', 17)
    c.setFillColor(C_FOREST)
    c.drawString(800, ly - 4, 'Operating profit')
    c.setFont('Mono', 18.5)
    c.drawRightString(1088, ly - 4, '$32.16')
    c.drawRightString(1198, ly - 4, '$260.80')
    c.setFont('Body', 13.5)
    c.setFillColor(C_MUTED)
    c.drawString(800, ly - 24, 'Before tax & recovery of $174 one-time launch budget')

    # Unit Economics Summary Box inside Col 2
    draw_card(c, 800, 408, 398, 116, fill=C_MINT, stroke=None, radius=8)
    draw_para(
        c, 814, 514,
        '• Contribution: $14.29 / account (~71.5% margin)\n• Modeled break-even: 2 paid accounts ($25/mo fixed)\n• Proposed Team Plan: $699 / 4-mo season (<=20 profiles)\n• Live purchases to date: 0 (guardian Stripe setup pending)',
        'Body', 14.5, C_INK, 372, 21
    )

    # Col 2 Bottom: What the Pilot Will Measure + Funnel Targets (0 live purchases)
    draw_card(c, 780, 66, 438, 310, fill=C_CARD, stroke=C_BORDER, radius=10)
    c.setFont('BodyBold', 16.5)
    c.setFillColor(C_FOREST)
    c.drawString(800, 344, 'WHAT THE PILOT WILL MEASURE')

    # 3 compact target funnel metric tiles (Website Visits / First Reports / Repeat Uploads)
    funnel_tiles = [
        ('60+', 'WEBSITE VISITS', 'Pilot target'),
        ('20', 'FIRST REPORTS', 'Free beta goal'),
        ('8+', 'REPEAT <=14d', '30d retention'),
    ]
    fx = 800
    for fnum, flbl, fsub in funnel_tiles:
        draw_card(c, fx, 248, 126, 84, fill=C_MINT, stroke=C_BORDER, radius=6)
        c.setFont('BodyBold', 22)
        c.setFillColor(C_FOREST_DARK)
        c.drawString(fx + 10, 304, fnum)
        c.setFont('BodyBold', 10.5)
        c.setFillColor(C_INK)
        c.drawString(fx + 10, 282, flbl)
        c.setFont('Body', 10.5)
        c.setFillColor(C_MUTED)
        c.drawString(fx + 10, 260, fsub)
        fx += 136

    draw_para(
        c, 800, 232,
        'Decision rule: If juniors finish clip 1 but rarely return within 30 days, adjust drill fit before expanding. Prospects: school coaches, USTA Texas, UTR Sports.',
        'Body', 14.5, C_INK, 398, 20
    )
    draw_pill(c, 800, 82, 'LIVE STRIPE BILLING: OFF UNTIL GUARDIAN SETUP', bg=C_INK, fg=C_LIME, font_size=12.5)

    # Col 3 (x: 1240 .. 1670, w=430): Advancement Timeline, Closing Decision & QR Code
    draw_subhead(c, 1240, 768, 'ADVANCEMENT TIMELINE & DECISION', C_FOREST, 18.5)
    draw_card(c, 1240, 66, 430, 666, fill=C_CARD, stroke=C_BORDER, radius=10)

    timeline = [
        ('1. BUILT (CURRENT)', 'Stroke recognition (265/360 v2, 261/360 v3), replay, shot timeline, 10/15/25m drills & retest loop.', C_FOREST_DARK, C_LIME),
        ('2. NEXT TEST', 'Verify phone tracking across new players, lighting & camera positions (strokes, usable clips, player count).', C_MINT, C_FOREST),
        ('3. LOCAL PILOT', 'Invite 20 families -> target 4 paid starts -> track 30-day second session before expanding.', C_CARD, C_INK),
    ]
    ty_t = 602
    for st_title, st_desc, bg, fg in timeline:
        draw_card(c, 1260, ty_t, 390, 110, fill=bg, stroke=C_BORDER, radius=8)
        c.setFont('BodyBold', 15.5)
        c.setFillColor(fg)
        c.drawString(1276, ty_t + 80, st_title)
        draw_para(c, 1276, ty_t + 70, st_desc, 'Body', 15, C_CREAM if bg == C_FOREST_DARK else C_INK, 358, 19)
        ty_t -= 122

    # Closing Point-To Decision
    draw_card(c, 1260, 212, 390, 134, fill=C_FOREST, stroke=C_LIME, radius=10, stroke_w=2)
    draw_para(
        c, 1276, 336,
        '"We\'ll invite 20 families. Our first target is 4 paid starts at $19.99. Before expanding to another team, we\'ll check if paying families upload a 2nd practice within 30 days."',
        'BodyBold', 15.5, C_CREAM, 358, 21
    )

    # Vector QR Code for https://playsmartcourt.com
    qr_widget = qr.QrCodeWidget('https://playsmartcourt.com')
    bounds = qr_widget.getBounds()
    qw = bounds[2] - bounds[0]
    qh = bounds[3] - bounds[1]
    qr_size = 114.0
    d_qr = Drawing(qr_size, qr_size, transform=[qr_size / qw, 0, 0, qr_size / qh, 0, 0])
    d_qr.add(qr_widget)
    renderPDF.draw(d_qr, c, 1260, 82)

    c.setFont('BodyBold', 17)
    c.setFillColor(C_INK)
    c.drawString(1388, 166, 'https://playsmartcourt.com')
    draw_para(
        c, 1388, 152,
        'Scan for live web studio & Courtside demo. Poster stands on its own without internet.',
        'Body', 15, C_MUTED, 260, 19
    )

    c.showPage()
    c.save()

    # Render high-res PNG preview via PyMuPDF (144 DPI -> 3456 x 5184 px)
    doc = fitz.open(str(OUT_PDF))
    page = doc[0]
    pix = page.get_pixmap(dpi=144, alpha=False)
    pix.save(str(OUT_PNG))
    print(f'Saved PDF ({OUT_PDF.stat().st_size/1024:.1f} KB) and PNG ({pix.width}x{pix.height}, {OUT_PNG.stat().st_size/(1024*1024):.2f} MB)')


if __name__ == '__main__':
    build_poster()
