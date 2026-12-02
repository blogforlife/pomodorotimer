# 生成托盘/应用图标 resources/icon.ico（运行: python tools/gen-icon.py）
from PIL import Image, ImageDraw

SIZE = 256
img = Image.new('RGBA', (SIZE, SIZE), (0, 0, 0, 0))
d = ImageDraw.Draw(img)

# 粉色圆形底
d.ellipse([8, 8, SIZE - 9, SIZE - 9], fill=(255, 92, 150, 255))
# 内层白圆
d.ellipse([70, 70, SIZE - 71, SIZE - 71], fill=(255, 255, 255, 255))
# 中心粉点
d.ellipse([108, 108, SIZE - 109, SIZE - 109], fill=(255, 92, 150, 255))

# 含 256px：Windows EXE/安装器图标要求大尺寸
img.save('resources/icon.ico', format='ICO', sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)])
img.save('resources/icon.png')
print('icons written to resources/ (含 256px)')
