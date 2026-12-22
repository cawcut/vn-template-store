"""Build a multi-size favicon matching the General default logo preview."""
from pathlib import Path
from PIL import Image, ImageDraw

root = Path(__file__).resolve().parent.parent
scale = 8
size = 32 * scale
canvas = Image.new('RGBA', (size, size))
draw = ImageDraw.Draw(canvas)
# General preview: neutral-01 surface, neutral-04 border, 8px radius.
draw.rounded_rectangle((0, 0, size - 1, size - 1), radius=8 * scale,
                       fill=(249, 250, 250, 255), outline=(222, 224, 227, 255), width=scale)
logo = Image.open(root / 'web/src/assets/image/vn-logo.png').convert('RGBA')
logo = logo.resize((24 * scale, 24 * scale), Image.Resampling.LANCZOS)
logo.putalpha(logo.getchannel('A').point(lambda alpha: round(alpha * 0.65)))
canvas.alpha_composite(logo, (4 * scale, 4 * scale))
canvas.save(root / 'web/assets/vn-favicon.ico', sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64)])
